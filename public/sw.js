self.addEventListener("push", (event) => {
  const test = event.data?.text() === "test";
  event.waitUntil(self.registration.showNotification(test ? "Bia reminders are working!" : "Practice Farsi with Bia", {
    body: test ? "Salâm! This is your test notification. Tap to open Bia." : "Salâm! Ready for a quick lesson or a few words to review?",
    icon: "/icon-192.png?v=2",
    tag: test ? "bia-test" : "bia-practice",
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (open) return open.focus();
    return self.clients.openWindow("/");
  })());
});
