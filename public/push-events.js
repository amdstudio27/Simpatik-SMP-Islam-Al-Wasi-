self.addEventListener('push', event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }

  const title = payload.title || 'Pengumuman SIMPATIK';
  const options = {
    body: payload.body || 'Ada pengumuman baru dari sekolah.',
    icon: payload.icon || './pwa-192x192.png',
    badge: payload.badge || payload.icon || './pwa-192x192.png',
    tag: payload.tag || 'simpatik-announcement',
    renotify: false,
    data: { url: payload.url || self.registration.scope },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || self.registration.scope, self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async clients => {
    for (const client of clients) {
      if (client.url.startsWith(self.registration.scope)) {
        const focused = await client.navigate(target);
        return (focused || client).focus();
      }
    }
    return self.clients.openWindow(target);
  }));
});
