import type { SVGProps } from "react";

// Ícones decorativos por padrão (aria-hidden). Traço 1,75, estilo uniforme, sem texto embutido.
type P = SVGProps<SVGSVGElement> & { size?: 20 | 24 };

function Base({ size = 24, children, ...rest }: P) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconHome = (p: P) => <Base {...p}><path d="M3 11.5 12 4l9 7.5" /><path d="M5 10v10h14V10" /></Base>;
export const IconSearch = (p: P) => <Base {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Base>;
export const IconPlus = (p: P) => <Base {...p}><path d="M12 5v14M5 12h14" /></Base>;
export const IconHeart = (p: P) => <Base {...p}><path d="M12 20s-7.5-4.6-9-9.5C2 7 4.5 4.5 7.5 4.5c1.8 0 3.3.9 4.5 2.5 1.2-1.6 2.7-2.5 4.5-2.5 3 0 5.5 2.5 4.5 6C19.5 15.4 12 20 12 20Z" /></Base>;
export const IconHeartFill = (p: P) => <Base {...p} fill="currentColor"><path d="M12 20s-7.5-4.6-9-9.5C2 7 4.5 4.5 7.5 4.5c1.8 0 3.3.9 4.5 2.5 1.2-1.6 2.7-2.5 4.5-2.5 3 0 5.5 2.5 4.5 6C19.5 15.4 12 20 12 20Z" /></Base>;
export const IconComment = (p: P) => <Base {...p}><path d="M21 12a8 8 0 0 1-11.8 7L4 20l1.2-4.2A8 8 0 1 1 21 12Z" /></Base>;
export const IconMail = (p: P) => <Base {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 7 8.5 6 8.5-6" /></Base>;
export const IconChat = (p: P) => <Base {...p}><path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" /><path d="M8 10.5h.01M12 10.5h.01M16 10.5h.01" /></Base>;
export const IconBell = (p: P) => <Base {...p}><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z" /><path d="M10 21h4" /></Base>;
export const IconUser = (p: P) => <Base {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></Base>;
export const IconUsers = (p: P) => <Base {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></Base>;
export const IconShield = (p: P) => <Base {...p}><path d="M12 3 4.5 6v5.5c0 4.5 3 8 7.5 9.5 4.5-1.5 7.5-5 7.5-9.5V6L12 3Z" /><path d="m9 12 2 2 4-4" /></Base>;
export const IconSun = (p: P) => <Base {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Base>;
export const IconMoon = (p: P) => <Base {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" /></Base>;
export const IconMonitor = (p: P) => <Base {...p}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></Base>;
export const IconX = (p: P) => <Base {...p}><path d="M6 6l12 12M18 6 6 18" /></Base>;
export const IconImage = (p: P) => <Base {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="m21 16-5-5-9 9" /></Base>;
export const IconCamera = (p: P) => <Base {...p}><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.5" /></Base>;
export const IconMore = (p: P) => <Base {...p}><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></Base>;
export const IconAlert = (p: P) => <Base {...p}><path d="M12 3 2 20h20L12 3Z" /><path d="M12 10v4M12 17v.1" /></Base>;
export const IconInfo = (p: P) => <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.1" /></Base>;
export const IconPoll = (p: P) => <Base {...p}><path d="M5 20V11M12 20V4M19 20v-6" /></Base>;
export const IconCheck = (p: P) => <Base {...p}><path d="m5 12.5 4.5 4.5L19 7" /></Base>;
export const IconWifiOff = (p: P) => <Base {...p}><path d="M2 8.8a15 15 0 0 1 4-2.3M22 8.8a15 15 0 0 0-8-3.7M5 12.5a10 10 0 0 1 3-1.8M19 12.5a10 10 0 0 0-4-2.3M9 16.5a5 5 0 0 1 6 0M12 20v.1M3 3l18 18" /></Base>;
export const IconDownload = (p: P) => <Base {...p}><path d="M12 4v11M7 11l5 5 5-5M5 20h14" /></Base>;
export const IconFlag = (p: P) => <Base {...p}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></Base>;
export const IconPencil = (p: P) => <Base {...p}><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1Z" /><path d="m14.5 6.5 3 3" /></Base>;
export const IconTrash = (p: P) => <Base {...p}><path d="M4 7h16" /><path d="M9 7V4.5h6V7" /><path d="M6 7l1 13h10l1-13" /><path d="M10 11v6M14 11v6" /></Base>;
export const IconSave = (p: P) => <Base {...p}><path d="M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" /><path d="M8 3v5h7V3" /><path d="M7 21v-8h10v8" /></Base>;
export const IconChevronDown = (p: P) => <Base {...p}><path d="m6 9 6 6 6-6" /></Base>;
export const IconLogOut = (p: P) => <Base {...p}><path d="M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></Base>;
export const IconSettings = (p: P) => <Base {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 14.5a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h0a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v0a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z" /></Base>;
export const IconChevronRight = (p: P) => <Base {...p}><path d="m9 6 6 6-6 6" /></Base>;
export const IconArrowLeft = (p: P) => <Base {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></Base>;
export const IconCheckAll = (p: P) => <Base {...p}><path d="m2 12.5 4.5 4.5L15 8M10 16.5l1 1L21 8" /></Base>;
export const IconEye = (p: P) => <Base {...p}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></Base>;
export const IconEyeOff = (p: P) => <Base {...p}><path d="m3 3 18 18" /><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M9.8 5.2A9.5 9.5 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.8 3.6M6.5 6.5C3.8 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.4-1.1" /></Base>;
export const IconLock = (p: P) => <Base {...p}><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></Base>;
export const IconArrowRight = (p: P) => <Base {...p}><path d="M5 12h14M13 6l6 6-6 6" /></Base>;
export const IconClock = (p: P) => <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M12 6.5V12l3.5 2" /></Base>;
export const IconSend = (p: P) => <Base {...p}><path d="m21 3-6.5 18-3.5-8-8-3.5L21 3Z" /><path d="M21 3 11 13" /></Base>;
export const IconMute = (p: P) => <Base {...p}><path d="M18 8a6 6 0 0 0-8.1-5.6M6 8v6l-2 3h14M10 21h4M3 3l18 18" /></Base>;
export const IconCalendar = (p: P) => <Base {...p}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" /></Base>;
export const IconNews = (p: P) => <Base {...p}><path d="M5 4h11a1 1 0 0 1 1 1v15H6a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1Z" /><path d="M17 8h2a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2h-1" /><path d="M7.5 8h6M7.5 12h6M7.5 16h4" /></Base>;
export const IconLeaf = (p: P) => <Base {...p}><path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15" /><path d="M5 19c2-4 5-7 9-9" /></Base>;
export const IconHelp = (p: P) => <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17v.1" /></Base>;
export const IconStar = (p: P) => <Base {...p}><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8 6.8 19.6l1-5.8-4.3-4.1 5.9-.9L12 3.5Z" /></Base>;
export const IconExternal = (p: P) => <Base {...p}><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></Base>;
export const IconArrowUp = (p: P) => <Base {...p}><path d="M12 19V5M6 11l6-6 6 6" /></Base>;
export const IconArrowDown = (p: P) => <Base {...p}><path d="M12 5v14M6 13l6 6 6-6" /></Base>;
export const IconPin = (p: P) => <Base {...p}><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.3" /></Base>;
export const IconCalendarStar = (p: P) => <Base {...p}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="m12 12.2.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L9.1 14.3l2-.3.9-1.8Z" /></Base>;
export const IconBolo = (p: P) => <Base {...p}><path d="M4 20h16v-6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v6Z" /><path d="M4 16.5c2 1.5 4 1.5 6 0s4-1.5 6 0 3 1 4 .3" /><path d="M12 12V8.5M12 4.2c.9 1 1.4 1.7 1.4 2.4a1.4 1.4 0 0 1-2.8 0c0-.7.5-1.4 1.4-2.4Z" /></Base>;
