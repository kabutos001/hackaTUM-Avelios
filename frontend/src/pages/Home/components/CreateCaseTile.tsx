import FeatherIcon from '../../../components/FeatherIcon';

export default function CreateCaseTile() {
  return (
    <button
      type="button"
      className="group border-vip-line bg-vip-panel hover:border-vip-mint flex min-h-56 cursor-pointer flex-col items-center justify-center gap-4 rounded-xl border p-6 transition-colors"
    >
      <span className="border-vip-mint text-vip-mint group-hover:bg-vip-mint group-hover:text-vip-panel rounded-full border-2 p-4 transition group-hover:scale-[1.03]">
        <FeatherIcon name="plus" size={48} strokeWidth={2} />
      </span>
      <span className="text-vip-mint text-lg font-bold">Create Case</span>
    </button>
  );
}
