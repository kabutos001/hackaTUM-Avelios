"""Interview a patient from the terminal, through the real voice pipeline.

Sends typed questions over the same WebSocket the app uses, so it exercises the
real prompt, model and persistence. Prints each reply with the time to first
audio, then asks for feedback on a suspected diagnosis.

    uv run python -m scripts.interview frank "Hello" "What brings you in?" \\
        --diagnosis "angina"

With no questions given it reads them from stdin, one per line — pipe a file in
to replay a scripted conversation. Needs the backend running (``--api`` to point
elsewhere).
"""

import argparse
import asyncio
import json
import sys
import time

import httpx
import websockets


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("patient")
    parser.add_argument("questions", nargs="*")
    parser.add_argument("--diagnosis", help="then request feedback on this diagnosis")
    parser.add_argument("--api", default="http://localhost:3000/api")
    args = parser.parse_args()
    questions = args.questions or [q.strip() for q in sys.stdin if q.strip()]

    http = httpx.Client(base_url=args.api, timeout=60)
    created = http.post("/training-sessions/", json={"patientId": args.patient})
    if created.status_code != 201:
        sys.exit(f"Could not create session: {created.text}")
    session_id = created.json()["data"]["id"]
    print(f"session {session_id}\n")

    ws_url = args.api.replace("http", "ws", 1) + "/roleplay/ws"
    async with websockets.connect(ws_url) as ws:
        await ws.send(json.dumps({"training_session_id": session_id}))
        pending = list(questions)
        sent_at = first_audio = None
        while True:
            frame = await asyncio.wait_for(ws.recv(), timeout=60)
            if isinstance(frame, bytes):
                first_audio = first_audio or time.monotonic()
                continue
            data = json.loads(frame)
            if "error" in data:
                sys.exit(f"error: {data['error']}")
            if data.get("type") == "turn_complete":
                latency = f"{first_audio - sent_at:.2f}s" if first_audio else "no audio"
                print(f"PATIENT  [{latency}] {data['response_text']}\n")
            # "connected" opens the conversation; "listening" follows each reply.
            if data.get("status") == ("listening" if sent_at else "connected"):
                if not pending:
                    break
                question = pending.pop(0)
                print(f"STUDENT  {question}")
                sent_at, first_audio = time.monotonic(), None
                await ws.send(json.dumps({"text": question}))

    if args.diagnosis:
        feedback = http.post(
            f"/training-sessions/{session_id}/feedback",
            json={"suspectedDiagnosis": args.diagnosis},
        )
        print(json.dumps(feedback.json(), indent=2))


if __name__ == "__main__":
    asyncio.run(main())
