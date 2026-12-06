// Ambient declarations for the type check (npm run typecheck). Not loaded by the browser.
interface Window { __WEBUI_DEV__?: boolean; webkitFullscreenElement?: Element; }
interface Document { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void>; webkitFullscreenEnabled?: boolean; }
interface HTMLElement { webkitRequestFullscreen?: () => Promise<void>; }
interface Event { prompt?: () => Promise<void>; userChoice?: Promise<{ outcome: string }>; }
