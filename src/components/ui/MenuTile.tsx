// 大厅右侧的菜单项：上面一行英文小标，下面中文大字，再下面一行实况。
// 切成平行四边形，左边一道钴蓝竖条；featured 那项整块钴蓝。

interface Props {
  kicker: string
  label: string
  hint: string
  warn?: boolean
  featured?: boolean
  onClick: () => void
}

export function MenuTile({ kicker, label, hint, warn, featured, onClick }: Props) {
  return (
    <button
      onClick={onClick}
      title={hint}
      className={`cut group block w-full text-left transition [--cut:16px] hover:translate-x-[-4px] ${
        featured
          ? 'btn-cobalt py-3 pl-8 pr-6 shadow-[inset_0_-3px_0_var(--color-gold-400)]'
          : 'bg-gradient-to-r from-night-800/95 to-night-800/75 py-2 pl-7 pr-6 shadow-[inset_4px_0_0_var(--color-cobalt-500),inset_0_-1px_0_rgba(245,184,46,.4)] hover:from-night-700/95'
      }`}
    >
      <span
        className={`kicker block text-[14px] ${featured ? 'text-[#dce6ff]' : 'text-cobalt-300'}`}
      >
        {kicker}
      </span>
      <span
        className={`block font-black leading-tight text-white ${featured ? 'text-[28px]' : 'text-xl'}`}
      >
        {label}
      </span>
      <span
        className={`mt-0.5 block truncate text-xs ${
          warn ? 'font-bold text-verm-300' : featured ? 'text-[#dce6ff]' : 'text-ink-500'
        }`}
      >
        {hint}
      </span>
    </button>
  )
}
