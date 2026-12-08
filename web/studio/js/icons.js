// Original line icons (24×24, stroked). Keys use SF Symbols *names* so generated SwiftUI
// can call Image(systemName:) with the same name; the artwork here is our own, not Apple's.
const P = {
  // common symbols lessons and student apps use (our own drawings)
  "person.2": "M9 5a3.3 3.3 0 1 0 0 6.6A3.3 3.3 0 0 0 9 5ZM3 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5M16 5.5a3 3 0 0 1 0 5.8M17.5 14.6c1.9.6 3.2 2.2 3.5 4.9",
  "archivebox": "M3.5 4.5h17v4h-17ZM5 8.5v11h14v-11M10 12h4",
  "battery.100": "M3 7.5h15v9H3ZM20.5 10.5v3M5.5 10h10v4h-10Z",
  "books.vertical": "M4 4h4v16H4ZM8 4h4v16H8ZM13 5.2l3.8-1 4.1 15.5-3.8 1Z",
  "fork.knife": "M6 3v5a3 3 0 0 0 6 0V3M9 3v18M17 21V3c-2.2 1.4-3 4.2-3 7.5 0 2 1 3 3 3",
  "gobackward.15": "M4.5 12a7.5 7.5 0 1 0 2.2-5.3M6.7 3.5v3.2h3.2M9.8 10v5M12.6 10H15M12.6 10v2.3h1.3a1.35 1.35 0 0 1 0 2.7h-1.3",
  "goforward.30": "M19.5 12a7.5 7.5 0 1 1-2.2-5.3M17.3 3.5v3.2h-3.2M8.6 10h2l-1.1 1.6a1.5 1.5 0 1 1-1 2.7M13.9 10a1.2 2.5 0 1 0 0 5 1.2 2.5 0 1 0 0-5Z",
  "mappin.and.ellipse": "M12 18.5s-5-4.8-5-8.5a5 5 0 0 1 10 0c0 3.7-5 8.5-5 8.5ZM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM7.5 17.5c-2 .5-3 1.1-3 1.8 0 1.2 3.4 2.2 7.5 2.2s7.5-1 7.5-2.2c0-.7-1-1.3-3-1.8",
  "pin": "M8.5 3.5h7M10 3.5v6l-3 3.5h10l-3-3.5v-6M12 13v7.5",
  "sun.min": "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 5v.5M12 18.5v.5M5 12h.5M18.5 12h.5M7 7l.4.4M16.6 16.6l.4.4M7 17l.4-.4M16.6 7.4l.4-.4",
  "tray": "M3.5 13.5 6 5h12l2.5 8.5v5h-17ZM3.5 13.5h5a3.5 3.5 0 0 0 7 0h5",
  "wind": "M3 9h11a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17h7",
  "fan": "M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM11.4 10.1C10.3 7 10.8 3.5 13.8 3.5c2.5 0 2.6 3.4-.9 6.9M13.9 12.6c3.2.5 6 2.6 4.5 5.2-1.3 2.2-4.3.5-5.4-4.3M10.3 13.2c-2.1 2.5-5.4 3.8-6.9 1.2-1.2-2.2 1.8-3.9 6.5-2.7",
  "building.2": "M3.5 21V8l6-3v16M9.5 21V3.5l11 3.5V21M2.5 21h19M13 9.5h1.5M17 10.5h1.5M13 13.5h1.5M17 14h1.5M13 17.5h1.5M17 17.5h1.5",
  "building.columns": "M3 9 12 4l9 5ZM5 9.5v8M9.5 9.5v8M14.5 9.5v8M19 9.5v8M3.5 17.5h17M2.5 20.5h19",
  "play": "M7.5 4.5v15l12-7.5Z",
  "play.circle": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM9.6 7.4v9.2l7.2-4.6Z",
  "pause": "M7 4.5h3v15H7ZM14 4.5h3v15h-3Z",
  "pause.circle": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM8.3 7.6h3v8.8h-3ZM12.7 7.6h3v8.8h-3Z",
  "stop.circle": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM8.6 8.6h6.8v6.8H8.6Z",
  "record.circle": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z",
  "shuffle": "M3.5 7.5h3.5c4.5 0 5.5 9 10 9h3.5M17.5 13.5l3 3-3 3M3.5 16.5h3.5c1.6 0 2.7-1.1 3.6-2.6M13.4 10.1c.9-1.5 2-2.6 3.6-2.6h3.5M17.5 4.5l3 3-3 3",
  "repeat": "M4.5 11V9.5a2.5 2.5 0 0 1 2.5-2.5h12.5M16.5 4l3 3-3 3M19.5 13v1.5a2.5 2.5 0 0 1-2.5 2.5H4.5M7.5 20l-3-3 3-3",
  "speaker": "M4 9.5h3.5L12 5.5v13l-4.5-4H4Z",
  "speaker.wave.1": "M4 9.5h3.5L12 5.5v13l-4.5-4H4ZM15 9.5a3.5 3.5 0 0 1 0 5",
  "speaker.wave.2": "M3.5 9.5H7l4.5-4v13l-4.5-4H3.5ZM14.5 9.5a3.5 3.5 0 0 1 0 5M17 7a7 7 0 0 1 0 10",
  "speaker.wave.3": "M3 9.5h3.5l4.5-4v13l-4.5-4H3ZM13.8 9.8a3 3 0 0 1 0 4.4M16.2 7.6a6.2 6.2 0 0 1 0 8.8M18.6 5.4a9.4 9.4 0 0 1 0 13.2",
  "speaker.slash": "M4 9.5h3.5L12 5.5v13l-4.5-4H4ZM15.5 9.5l5 5M20.5 9.5l-5 5",
  "lock.open": "M6 10.5h12v10H6ZM8.5 10.5V8a3.5 3.5 0 0 1 6.8-1.2",
  "arrow.right": "M4.5 12h15M13.5 6l6 6-6 6",
  "arrow.left": "M19.5 12h-15M10.5 6l-6 6 6 6",
  "chevron.up": "m5.5 14.5 6.5-6.5 6.5 6.5",
  "line.3.horizontal": "M4 7h16M4 12h16M4 17h16",
  "bubble.left": "M12 4.5c4.7 0 8.5 3 8.5 6.8s-3.8 6.8-8.5 6.8c-1 0-2-.1-2.9-.4L4.5 19.5l1.2-3.6C4.3 14.7 3.5 13.1 3.5 11.3c0-3.8 3.8-6.8 8.5-6.8Z",
  "gift": "M4 8.5h16v4H4ZM5.5 12.5v8h13v-8M12 8.5v12M12 8.5C10.5 5 7 4.5 7 6.5S10 8.5 12 8.5c2 0 5-.1 5-2s-3.5-1.5-5 2",
  "tag": "M3.5 4.5v7l9 9 8-8-9-9h-7ZM8 8a.5.5 0 1 0 0 .01",
  "cloud.sun": "M9.5 5V3.5M4.5 9.5H3M5.9 5.9 4.8 4.8M13.1 5.9l1.1-1.1M6.4 12A3.5 3.5 0 1 1 12.6 8.4M8.5 20.5a3.5 3.5 0 0 1-.4-7 4.7 4.7 0 0 1 9 1.2 3 3 0 0 1-.4 5.8Z",
  "flame": "M12 21c-3.9 0-6.5-2.6-6.5-6.2C5.5 10 10 8 10 3.5c3 1.7 4.5 4.4 4.3 7.3 1-.6 1.7-1.6 2-2.8 1.4 1.5 2.2 3.8 2.2 6.3 0 4-2.6 6.7-6.5 6.7Z",
  "drop": "M12 3.5s-6 6.6-6 11a6 6 0 0 0 12 0c0-4.4-6-11-6-11Z",
  "headphones": "M4 17v-4a8 8 0 0 1 16 0v4M4 14.5h3.5v6H4ZM16.5 14.5H20v6h-3.5Z",
  "battery.25": "M3 7.5h15v9H3ZM20.5 10.5v3M5.5 10h3v4h-3Z",
  "car": "M4 16.5v-4l2-5h12l2 5v4ZM4 12.5h16M5 16.5v2.5h2.5v-2.5M16.5 16.5v2.5H19v-2.5M7 14.5h.01M17 14.5h.01",
  "bicycle": "M5.5 12a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM18.5 12a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM5.5 15.5 9 9h7l2.5 6.5M9 9l3.5 6.5L16 9M8 6.5h2.5M15 6.5h2l1 2.5",
  "figure.walk": "M13 3.5a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5ZM8 12l2.5-3.5 3.5-.5 1.5 4 2.5 1.5M12.5 8.5l-1 6 3 3 1 3.5M11.5 14.5l-2 3-3 3",
  "arrow.down.right.and.arrow.up.left":"M4 14h6v6M20 10h-6V4M10 14l-6.5 6.5M14 10l6.5-6.5",
  "graduationcap": "M2.5 9 12 4.5 21.5 9 12 13.5ZM6.5 11v4.5c1.5 1.5 3.4 2.3 5.5 2.3s4-.8 5.5-2.3V11M21.5 9v6",
  "lightbulb": "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z",
  "timer": "M12 7v5.5l3 2M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM10 1.8h4",
  "bolt.fill": "M13.5 2.5 5 13.5h6l-1.5 8 8.5-11h-6Z",
  "rectangle.on.rectangle.angled": "M8 3.5h12.5v12.5H8ZM4 8v12.5h12.5",
  "target": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z",
  "hammer": "M14 6.5 6 14.5l3.5 3.5 8-8M12.5 4.5l2-1.5 5 5-1.5 2M3.5 20.5 7 17",
  "rectangle.stack.badge.play": "M5 7.5h14v12H5ZM7 5h10M9 2.8h6M10.5 11v5l4-2.5Z",
  "house": "M3 11.5 12 4l9 7.5M5.5 9.5V20h4.5v-6h4v6h4.5V9.5",
  "magnifyingglass": "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 20 20",
  "gearshape": "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM12 2.8l1.6 2.5 2.9-.7.7 2.9 2.5 1.6-1.3 2.9 1.3 2.9-2.5 1.6-.7 2.9-2.9-.7L12 21.2l-1.6-2.5-2.9.7-.7-2.9-2.5-1.6L5.6 12 4.3 9.1l2.5-1.6.7-2.9 2.9.7Z",
  "person": "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.5 20.5c.8-3.8 3.9-6 7.5-6s6.7 2.2 7.5 6",
  "person.crop.circle": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM6.3 18c1.2-2 3.3-3 5.7-3s4.5 1 5.7 3",
  "bell": "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15ZM10 20.5a2 2 0 0 0 4 0",
  "heart": "M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z",
  "star": "m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.8L12 16.8l-5.3 2.8 1.1-5.8-4.3-4.1 5.9-.8Z",
  "plus": "M12 5v14M5 12h14",
  "minus": "M5 12h14",
  "checkmark": "m5 12.5 4.5 4.5L19 7.5",
  "xmark": "M6 6l12 12M18 6 6 18",
  "trash": "M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13h9l1-13M10 10v6.5M14 10v6.5",
  "square.and.arrow.up": "M12 3v12M8 7l4-4 4 4M8 10.5H5.5V20h13v-9.5H16",
  "square.and.arrow.down": "M12 3v12M8 11l4 4 4-4M8 10.5H5.5V20h13v-9.5H16",
  "chevron.right": "m9.5 5.5 6.5 6.5-6.5 6.5",
  "chevron.left": "M14.5 5.5 8 12l6.5 6.5",
  "chevron.down": "m5.5 9.5 6.5 6.5 6.5-6.5",
  "folder": "M3.5 7V18.5h17V8.5h-8.5l-2-2.5H3.5Z",
  "doc": "M6 3.5h8l4 4V20.5H6ZM14 3.5v4h4",
  "doc.text": "M6 3.5h8l4 4V20.5H6ZM14 3.5v4h4M9 11.5h6M9 14.5h6M9 17.5h4",
  "terminal": "M4 5.5h16v13H4ZM7.5 10l2.5 2-2.5 2M12 14.5h4",
  "book": "M12 6.5c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5ZM12 6.5v13",
  "swift": "M19.5 15.5c1.5-4-1-8.5-5.5-11.5 2.5 2.5 3.5 6 2.5 8.5C13.5 10.5 9 7.5 5 4.5c2.5 3 6 6 8 7.5-3-1.5-6.5-3.5-9-5.5 2.5 4 7 8 11.5 9.5-3 1.5-7 1.5-10.5-.5 2.5 2.5 6.5 4 10 3.5 2 0 3.5 1 4.5 2 .5-1.5 0-3-1-4Z",
  "doc.on.doc": "M8.5 7.5h7.5l3 3v10H8.5ZM5.5 16.5v-13H13",
  "pencil": "M4.5 19.5 5.5 15 16 4.5l3.5 3.5L9 18.5ZM14 6.5l3.5 3.5",
  "list.bullet": "M9.5 6.5h10M9.5 12h10M9.5 17.5h10M5 6.5h.01M5 12h.01M5 17.5h.01",
  "stop": "M6.5 6.5h11v11h-11Z",
  "mic": "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6",
  "waveform": "M3.5 10.5v3M7 7.5v9M10.5 4v16M14 8v8M17.5 5.5v13M21 10v4",
  "rotate.right": "M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9M19.5 4v5h-5",
  "arrow.up.right.square": "M13.5 4.5h6v6M19.5 4.5 11 13M17.5 14v5.5h-13v-13H10",
  "ipad": "M4.5 3.5h15v17h-15ZM10.5 18h3",
  "blank": "M12 12h0",
  "rectangle": "M3 6.5h18v11H3Z",
  "rectangle.portrait": "M6.5 3h11v18h-11Z",
  "arrow.up.left.and.arrow.down.right": "M4 10V4h6M4 4l6.5 6.5M20 14v6h-6M20 20l-6.5-6.5",
  "square.grid.2x2": "M4.5 4.5h6v6h-6ZM13.5 4.5h6v6h-6ZM4.5 13.5h6v6h-6ZM13.5 13.5h6v6h-6Z",
  "iphone": "M7.5 2.5h9a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 20V4a1.5 1.5 0 0 1 1.5-1.5ZM10.5 5h3",
  "play.fill": "M7.5 4.5v15l12-7.5Z",
  "envelope": "M3.5 6h17v12h-17ZM3.5 6.5l8.5 7 8.5-7",
  "phone": "M6.5 3.5h3l1.5 4-2 1.5a10 10 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15.5 15.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z",
  "message": "M4 5.5h16v10.5H9.5L5.5 19.5v-3.5H4Z",
  "calendar": "M4.5 6h15v14h-15ZM4.5 10h15M8.5 3.5v4M15.5 3.5v4",
  "clock": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 7.5V12l3 2",
  "map": "m3.5 6 5.5-2 6 2 5.5-2v14l-5.5 2-6-2-5.5 2ZM9 4v14M15 6v14",
  "location": "M20 4 4 11l7 2 2 7Z",
  "camera": "M3.5 8h4l1.5-2.5h6L16.5 8h4v11h-17ZM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z",
  "photo": "M3.5 5h17v14h-17ZM3.5 16l5-5 4 4 2.5-2.5 5.5 5.5M15.5 8.5h.01",
  "cart": "M3 4h2.5l2 11h11l2-8H6.5M9 19.5h.01M17 19.5h.01",
  "creditcard": "M3.5 6h17v12h-17ZM3.5 10h17M7 14.5h4",
  "bookmark": "M6.5 3.5h11v17L12 16.5l-5.5 4Z",
  "flag": "M5.5 21V4M5.5 4.5h12l-2.5 4 2.5 4h-12",
  "bolt": "M13 3 5.5 13.5H12l-1 7.5 7.5-10.5H12Z",
  "sparkles": "M10 4l1.6 4.4L16 10l-4.4 1.6L10 16l-1.6-4.4L4 10l4.4-1.6ZM17.5 14l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8Z",
  "moon": "M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z",
  "sun.max": "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  "globe": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5C9.5 18 8.5 15 8.5 12s1-6 3.5-8.5",
  "lock": "M6 10.5h12v10H6ZM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5",
  "paperplane": "M20.5 3.5 3.5 10.5l7 3 3 7ZM10.5 13.5l10-10",
  "info.circle": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 11v5.5M12 7.5h.01",
  "questionmark.circle": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5M12 17h.01",
  "ellipsis": "M6 12h.01M12 12h.01M18 12h.01",
  "ellipsis.circle": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM8 12h.01M12 12h.01M16 12h.01",
  "arrow.uturn.backward": "M9 14.5 4.5 10 9 5.5M4.5 10H14a5.5 5.5 0 0 1 0 11h-3",
  "arrow.uturn.forward": "M15 14.5l4.5-4.5L15 5.5M19.5 10H10a5.5 5.5 0 0 0 0 11h3",
  "arrow.up": "M12 19.5v-15M6 10.5l6-6 6 6",
  "arrow.down": "M12 4.5v15M6 13.5l6 6 6-6",
  "chart.bar": "M5 20V13M10 20V8M15 20V11M20 20V4M3.5 20.5h17",
  "music.note": "M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM9 18V5l10-2v12.5M19 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  "airplane": "M21 12.5 13.5 11 9.5 3.5H7.5l2 7.5-4.5 1L3.5 9.5H2.5l1 3-1 3h1l1.5-2.5 4.5 1-2 7.5h2l4-7.5 7.5-1.5Z",
  "leaf": "M5 19c0-8 5-14 15-14 0 10-6 15-14 15M5 19l8-8",
  "cloud": "M7 18.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 3.75 3.75 0 0 1-.5 7.5Z",
  "wifi": "M3 9a13 13 0 0 1 18 0M6 12.5a8.5 8.5 0 0 1 12 0M9 16a4 4 0 0 1 6 0M12 19.5h.01",
  "qrcode": "M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h2.5v2.5H14ZM18 18h2v2h-2ZM18 14h2M14 19.5h2",
  "eye": "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  "link": "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  "textformat": "M4 19 9 5h1l5 14M6 14h7M15 12.5a3 3 0 1 1 3 3h-3v-6h3M18 15.5v3.5",
  "slider.horizontal.3": "M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4",
  "switch.2": "M8 6h8a3.5 3.5 0 0 1 0 7H8a3.5 3.5 0 0 1 0-7ZM16 9.5h.01M4 18.5h16",
  "character.cursor.ibeam": "M3.5 17 7 7h1l3.5 10M5 13.5h5M17 5v14M15 5h4M15 19h4",
  "rectangle.split.3x1": "M3.5 6h17v12h-17ZM9.2 6v12M14.8 6v12",
  "rectangle.split.1x3": "M6 3.5h12v17H6ZM6 9.2h12M6 14.8h12",
  "square.stack": "M5 8h14v12H5ZM7 5h10M9 2.5h6",
  "list.bullet.rectangle": "M3.5 4.5h17v15h-17ZM8 9h9M8 12h9M8 15h9M6 9h.01M6 12h.01M6 15h.01",
  "line.horizontal": "M4 12h16",
  "arrow.left.and.right": "M3.5 12h17M7 8.5 3.5 12 7 15.5M17 8.5l3.5 3.5-3.5 3.5",
  "capsule": "M8 7.5h8a4.5 4.5 0 0 1 0 9H8a4.5 4.5 0 0 1 0-9Z",
  "plus.forwardslash.minus": "M5 7h6M8 4v6M13 20l6-16M14 17h6",
  "square.on.square": "M8.5 8.5h11v11h-11ZM15.5 8.5v-4h-11v11h4",
  "sidebar.left": "M3.5 5h17v14h-17ZM9.5 5v14M5.5 8h2M5.5 11h2",
  "sidebar.right": "M3.5 5h17v14h-17ZM14.5 5v14M16.5 8h2M16.5 11h2",
  "exclamationmark.triangle": "M12 4 21 19.5H3ZM12 10v4.5M12 17h.01",
  "xmark.octagon": "M8.3 3.5h7.4l4.8 4.8v7.4l-4.8 4.8H8.3l-4.8-4.8V8.3ZM9.5 9.5l5 5M14.5 9.5l-5 5",
  "checkmark.circle": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM8.5 12.2l2.4 2.4 4.6-4.8",
  "rectangle.righthalf.inset.filled": "M3.5 5h17v14h-17ZM13 5v14M15 8h3v8h-3Z",
  "arrow.clockwise": "M19 12a7 7 0 1 1-2.05-4.95M19 4.5v4h-4",
  "chevron.left.forwardslash.chevron.right": "M8 7l-5 5 5 5M16 7l5 5-5 5M14 4.5l-4 15",
  "rectangle.portrait.and.arrow.right": "M14 4.5H5.5v15H14M10 12h10.5M17 8.5l3.5 3.5-3.5 3.5",
  "circle.lefthalf.filled": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 3.5v17",
  "tray.and.arrow.down": "M3.5 13.5h5l1.5 2.5h4l1.5-2.5h5V20h-17ZM12 3.5v9M8.5 9l3.5 3.5L15.5 9",
  "app": "M7 3.5h10A3.5 3.5 0 0 1 20.5 7v10a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V7A3.5 3.5 0 0 1 7 3.5Z",
  "rectangle.on.rectangle": "M3.5 7.5h13v11h-13ZM7.5 4.5h13v11",
  "dial.min": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 12 8.5 8.5",
  "number": "M9.5 4 7.5 20M16.5 4l-2 16M4.5 9h16M3.5 15h16",
  "rectangle.stack": "M4.5 9h15v11h-15ZM6.5 6h11M8.5 3.5h7",
  "checklist": "M4 6.5l1.5 1.5L8 5.5M4 12.5l1.5 1.5L8 11.5M4 18.5l1.5 1.5L8 17.5M11 7h9M11 13h9M11 19h9",
  "gauge": "M4 17a8 8 0 1 1 16 0M12 17l4-6M3.5 17h17",
  "circle": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z",
  "oval": "M12 6.5c-4.7 0-8.5 2.5-8.5 5.5s3.8 5.5 8.5 5.5 8.5-2.5 8.5-5.5-3.8-5.5-8.5-5.5Z",
  "square.grid.3x3": "M4 4h4.5v4.5H4ZM9.75 4h4.5v4.5h-4.5ZM15.5 4H20v4.5h-4.5ZM4 9.75h4.5v4.5H4ZM9.75 9.75h4.5v4.5h-4.5ZM15.5 9.75H20v4.5h-4.5ZM4 15.5h4.5V20H4ZM9.75 15.5h4.5V20h-4.5ZM15.5 15.5H20V20h-4.5Z",
  "rectangle.3.group": "M3.5 8h4.5v8H3.5ZM9.75 8h4.5v8h-4.5ZM16 8h4.5v8H16Z",
  "paintpalette": "M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-1 1.6-2.1-.5-1.3.3-2.4 1.7-2.4h2.2c1.8 0 3-1.3 3-3.2 0-5.1-3.8-9.3-8.5-9.3ZM7.5 11h.01M9.5 7.5h.01M14.5 7.5h.01M17 11h.01",
  "play.rectangle": "M3.5 5.5h17v13h-17ZM10 9v6l5-3Z",
  "chart.pie": "M11 4.5a8 8 0 1 0 8.5 8.5H11ZM14 2.5v7.5h7.5A7.5 7.5 0 0 0 14 2.5Z",
  "chart.xyaxis.line": "M4 3.5v16.5h16.5M7.5 15.5l3.5-4.5 3 2.5 5-6.5",
  "eyedropper": "M16 3.5l4.5 4.5-2.5 2.5-4.5-4.5ZM14.5 7.5 5.5 16.5 4.5 20.5l4-1 9-9",
  "doc.on.clipboard": "M8.5 4.5h-3v16h13v-16h-3M8.5 3h7v3h-7ZM9 11h6M9 14.5h6M9 18h4",
  "square.dashed": "M4 7V4h3M10 4h4M17 4h3v3M20 10v4M20 17v3h-3M14 20h-4M7 20H4v-3M4 14v-4",
  "arrow.up.and.down": "M12 3.5v17M8 7.5l4-4 4 4M8 16.5l4 4 4-4",
  "list.bullet.indent": "M4 6h.01M8 6h12M8 11.5h.01M12 11.5h8M8 17h.01M12 17h8",
  "tablecells": "M3.5 5h17v14h-17ZM3.5 9.5h17M3.5 14.25h17M9.5 5v14M15 5v14",
  "text.alignleft": "M4 6h16M4 10h11M4 14h16M4 18h9",
  "mappin": "M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11ZM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z",
  "chevron.up.chevron.down": "M8 9.5l4-4 4 4M8 14.5l4 4 4-4",
};

export const iconNames = Object.keys(P);

// Hand-drawn solid versions where the automatic fill (below) wouldn't look right.
const SOLID = {
  "house": "M12 2.9 2.4 10.9a1.1 1.1 0 0 0 1.4 1.7l1.1-.9V20a1.2 1.2 0 0 0 1.2 1.2H10v-5.7h4v5.7h3.9a1.2 1.2 0 0 0 1.2-1.2v-8.3l1.1.9a1.1 1.1 0 0 0 1.4-1.7Z",
  "person": "M12 2.8a4.6 4.6 0 1 1 0 9.2 4.6 4.6 0 0 1 0-9.2ZM3.4 19.9c.7-4.3 4.2-6.6 8.6-6.6s7.9 2.3 8.6 6.6a1.1 1.1 0 0 1-1.1 1.3h-15a1.1 1.1 0 0 1-1.1-1.3Z",
  "person.crop.circle": "M12 2.3a9.7 9.7 0 1 1 0 19.4 9.7 9.7 0 0 1 0-19.4ZM12 6.6a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6ZM6.3 17.7c1.3 1.7 3.4 2.7 5.7 2.7s4.4-1 5.7-2.7c-1.2-1.7-3.3-2.8-5.7-2.8s-4.5 1.1-5.7 2.8Z",
  "bell": "M12 2.6a6.3 6.3 0 0 0-6.3 6.3v5.3l-1.9 2.6a.9.9 0 0 0 .7 1.4h15a.9.9 0 0 0 .7-1.4l-1.9-2.6V8.9A6.3 6.3 0 0 0 12 2.6ZM9.3 19.3a2.7 2.7 0 0 0 5.4 0Z",
  "mic": "M12 2.5a3.3 3.3 0 0 0-3.3 3.3v6a3.3 3.3 0 0 0 6.6 0v-6A3.3 3.3 0 0 0 12 2.5ZM5.2 11a.8.8 0 0 1 1.6 0 5.2 5.2 0 0 0 10.4 0 .8.8 0 0 1 1.6 0 6.8 6.8 0 0 1-6 6.75v2.75h2.3a.8.8 0 0 1 0 1.6H8.9a.8.8 0 0 1 0-1.6h2.3v-2.75A6.8 6.8 0 0 1 5.2 11Z",
  // the mark Sign in with Apple buttons carry (Image(systemName: "apple.logo")); our own drawing of it
  "apple.logo": "M16.3 12.6c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.6-1.3-.1-2.5.8-3.1.8-.7 0-1.7-.7-2.7-.7-1.4 0-2.7.8-3.4 2.1-1.5 2.5-.4 6.3 1 8.3.7 1 1.5 2.1 2.6 2.1 1 0 1.4-.7 2.7-.7s1.6.7 2.7.6c1.1 0 1.8-1 2.5-2 .8-1.2 1.1-2.3 1.1-2.4 0 0-2.2-.8-2.2-3.3ZM14.3 6.2c.6-.7 1-1.6.9-2.6-.8 0-1.8.5-2.4 1.3-.5.6-1 1.6-.9 2.5.9.1 1.8-.5 2.4-1.2Z",
  "magnifyingglass": "M10.5 3a7.5 7.5 0 0 1 6 12l4.3 4.3a1.2 1.2 0 0 1-1.7 1.7L14.8 16.7A7.5 7.5 0 1 1 10.5 3Zm0 2.4a5.1 5.1 0 1 0 0 10.2 5.1 5.1 0 0 0 0-10.2Z",
};
// Other SF Symbols names for a drawing we already have.
const ALIAS = { gear: "gearshape", "gear.circle": "gearshape", "pin.circle": "pin", "person.3": "person.2", "fanblades": "fan" };
let maskSeq = 0;
const ns = "http://www.w3.org/2000/svg";
const el = (tag, attrs) => { const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

/**
 * Returns a new <svg> element for the icon. A name ending in ".fill" (or opts.fill) draws the solid
 * variant, like SF Symbols: closed shapes are filled and the inner detail lines are cut out.
 * Unknown names fall back to their base name (e.g. "heart.circle" → "heart"), then to "app".
 */
export function icon(name, { size = 24, weight = 1.8, fill = false } = {}) {
  let base = ALIAS[name] ?? name;
  if (!P[base] && /\.fill$/.test(base) && ALIAS[base.replace(/\.fill$/, "")]) base = ALIAS[base.replace(/\.fill$/, "")] + ".fill";
  if (!P[base] && /\.fill$/.test(base)) { fill = true; base = base.replace(/\.fill$/, ""); }
  if (base === "sparkles") fill = true; // SF Symbols draws these solid even without ".fill"
  if (!P[base] && !SOLID[base]) base = base.replace(/\.(circle|square|slash|badge\.[a-z]+)$/, "");
  if (!P[base] && !SOLID[base]) base = "app";
  if (!P[base] && SOLID[base]) fill = true; // a solid-only symbol (apple.logo)
  const svg = el("svg", { viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": "true" });
  if (!fill || base === "plus" || base === "minus" || base === "checkmark" || base.startsWith("chevron") || base.startsWith("arrow")) {
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", weight);
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    const path = el("path", { d: P[base] });
    if (base === "play.fill") path.setAttribute("fill", "currentColor");
    svg.append(path);
    return svg;
  }
  if (SOLID[base]) {
    svg.append(el("path", { d: SOLID[base], fill: "currentColor", "fill-rule": "evenodd" }));
    return svg;
  }
  // automatic solid: closed subpaths filled (even-odd, so inner closed shapes become holes),
  // open subpaths (detail lines) knocked out of the fill through a mask.
  const parts = P[base].split(/(?=M)/).map((s) => s.trim()).filter(Boolean);
  const closed = parts.filter((s) => /z\s*$/i.test(s)).join(" ");
  const open = parts.filter((s) => !/z\s*$/i.test(s)).join(" ");
  if (!closed) { // nothing to fill (e.g. a bare line icon): just draw it bolder
    svg.append(el("path", { d: P[base], fill: "none", stroke: "currentColor", "stroke-width": weight + 0.5, "stroke-linecap": "round", "stroke-linejoin": "round" }));
    return svg;
  }
  const id = `ifm${++maskSeq}`;
  const mask = el("mask", { id, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: 24, height: 24 });
  mask.append(el("path", { d: closed, fill: "#fff", "fill-rule": "evenodd", stroke: "#fff", "stroke-width": weight, "stroke-linejoin": "round" }));
  if (open) mask.append(el("path", { d: open, fill: "none", stroke: "#000", "stroke-width": weight, "stroke-linecap": "round", "stroke-linejoin": "round" }));
  const defs = el("defs", {});
  defs.append(mask);
  svg.append(defs, el("rect", { x: 0, y: 0, width: 24, height: 24, fill: "currentColor", mask: `url(#${id})` }));
  return svg;
}

/** Small DOM builder. Text is always set with textContent, never parsed as HTML. */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "text") el.textContent = v;
    else if (k in el && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
