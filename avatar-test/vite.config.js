import { defineConfig, loadEnv } from 'vite';
export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    server: {
      proxy: {'/api': {target: env.VIP_BACKEND || 'http://127.0.0.1:3000', ws: true, changeOrigin: true}},
    },
    plugins: [{
      name: 'local-simli-token',
      configureServer(server) {
        let busy = false;
        server.middlewares.use('/simli-token', async (req,res) => {
          res.setHeader('Content-Type','application/json');
          res.setHeader('Cache-Control','no-store');
          const reply = (status,body) => {res.statusCode=status;res.end(JSON.stringify(body));};
          if (req.method !== 'POST') return reply(405,{error:'POST required'});
          if (req.headers.origin !== 'http://127.0.0.1:5174' && req.headers.origin !== 'http://localhost:5174') return reply(403,{error:'Local browser only'});
          if (!env.SIMLI_API_KEY) return reply(503,{error:'Set SIMLI_API_KEY in avatar-test/.env.local and restart Vite.'});
          if (busy) return reply(429,{error:'Another token request is running.'});
          busy=true;
          try {
            const r=await fetch('https://api.simli.ai/compose/token',{
              method:'POST',headers:{'x-simli-api-key':env.SIMLI_API_KEY,'Content-Type':'application/json'},
              body:JSON.stringify({faceId:env.SIMLI_FACE_ID || 'c060fe44-9b14-43e8-b92c-83a0e230db11',...(env.SIMLI_BACKGROUND_ID?.trim() ? {background_id:env.SIMLI_BACKGROUND_ID.trim()} : {}),maxSessionLength:600,maxIdleTime:120,handleSilence:true,streaming_width:1366,streaming_height:768}),
              signal:AbortSignal.timeout(15000)
            });
            const data=await r.json();
            if(!r.ok || !data.session_token) return reply(502,{error:'Simli token request failed (HTTP '+r.status+'). Check your key, face and credits.'});
            reply(200,{session_token:data.session_token});
          } catch {reply(502,{error:'Could not reach Simli.'});} finally {busy=false;}
        });
      }
    }]
  };
});
