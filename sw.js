const CACHE = 'tasker-v1134'
const CORE = [
 './reports-ctba-v1130.js?build=1132',
 './ctba-template-v1130.json',
 './module-departure-work-v1128.js',
 './module-departure-work-v1128.css',
 './module-departure-order-v1126.js?build=1128',
 './module-departure-order-v1126.css?build=1129',
 './module-dispatch-v1123.js?build=1125',
 './tasker-transfer-v1117.js?build=1124',
 './module-photo-storage-v1114.js',
 './tasker-refresh-v1113.js',
 './tasker-rescue-v1112.js',
 './module-detail-v1111.css',
 './module-status-v1095.js?build=1119',
 './project-portal-v1110.js',
 './module-drawing-viewer-v1109.css',
 './module-drawing-viewer-v1109.js',
 './module-dupliko-style-v1107.css?build=1119',
 './module-dupliko-style-v1107.js?build=1119',
 './module-daily-reports-v1106.js?build=1108',
 './module-daily-reports-v1106.css',
 './module-drawings-v1103.js?build=1105',
 './module-drawings-v1103.css?build=1105',
 './drawings/MV/catalog.json',
 './drawings/MVS/catalog.json',
 './module-action-icons-v1102.js',
 './module-action-icons-v1102.css',
 './module-hall-premium-v1099.css',
 './module-hall-premium-v1099.js',
 './module-vtr-v1098.js?build=1134',
 './module-vtr-v1098.css',
 './module-costing-v1097.css',
  './module-costing-archive-v1094.js',
  './module-costing-archive-v1094.css',
  './module-costing-stamp-v1093.js',
  './module-costing-monthly-v1092.css',
  './private-expenses-model-v1080.js',
  './private-expenses-v1080.js?build=1085',
  './private-expenses-v1080.css?build=1085',
  './module-status-glow-v1079.css',
  './module-status-polish-v1078.css',
  './employee-hours-header-v1073.js?build=1085',
  './module-photo-filter-v1059.js?build=1122',
  './tasker-sync-v105.js?build=1114',
  './module-status-snapshot-v104.js?build=1075',
  './vendor/html2canvas-1.4.1.min.js',
  './module-status-model-v103.js?build=1119',
  './module-status-v1095.js',
  './module-boq-templates.js?build=1086',


  './module-costing-v1089.css',
  './module-costing-v1097.js?build=1116',
  './module-phase-order-v1090.js',
  './module-costing-pdf-v1097.js?build=1116',
  './module-status-v103.css?build=1075',
  './employee-hours-archive-v102.js?build=102',
  './employee-hours-books-v97.js?build=97',
  './employee-hours-model-v94.js?build=1085',
  './employee-hours-export-v100.js?build=1121',
  './employee-hours-stamp-v1120.png',
  './employee-hours-v98.js?build=1085',
  './',
  './index.html',
  './manifest.webmanifest',
  './style-v51.css?build=51',
  './drive-endpoint-v52.js?build=82',
  './receipt-ledger-v57.js?build=82',
  './pdf-window-v59.js?build=82',
  './password-3d-v60.js?build=82',
  './about-author-v61.js?build=82',
  './about-polish-v62.js?build=82',
  './about-fix-v63.js?build=82',
  './about-exact-v64.js?build=82',
  './about-image-v65.js?build=82',
  './diary-template-v67.js?build=82',
  './diary-template-v68.js?build=82',
  './diary-template-v69.js?build=82',
  './nav-icons-v71.js?build=82',
  './dashboard-live-v72.js?build=82',
  './control-order-v76.js?build=82',
  './reports-project-v81.js?build=1079',
  './reports-archive-v81.js?build=1079',
  './tasker-about-v66.jpg',
  './main-v51.js?build=1079',
  './materials.js',
  './icon-192.svg',
  './icon-512.svg',
  './profile-stefan.svg'
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(CORE.map((url) => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) caches.open(CACHE).then((cache) => cache.put('./index.html', response.clone()))
          return response
        })
        .catch(() => caches.match('./index.html'))
    )
    return
  }

  event.respondWith(
    caches.match(request).then((cached) =>
      fetch(request)
        .then((response) => {
          if (response.ok && new URL(request.url).origin === self.location.origin) {
            caches.open(CACHE).then((cache) => cache.put(request, response.clone()))
          }
          return response
        })
        .catch(() => cached || Response.error())
    )
  )
})
