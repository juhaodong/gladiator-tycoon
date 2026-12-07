// 本地沙盒：开发服务器上地址带 ?offline 时不连 Firebase，存档放 localStorage，
// 用一个假的登录用户。只为看界面、截图、调 UI 用；生产构建里恒为 false。
export const OFFLINE: boolean =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has('offline')
