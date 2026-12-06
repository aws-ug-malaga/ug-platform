# NFC tags

## Which tags

- **NTAG213** (cheap, €0.30–1): enough for most groups. The activation window
  stops people from using a shared URL outside the event.
- **NTAG 424 DNA** with SUN (€1–3): each tap generates a new signature, so the
  URL can't be copied. Only if you see abuse. Support is a roadmap item.

## Writing a tag

1. In the admin panel, open the event and copy **NFC tag URL**.
2. Use any NFC writer app (e.g. *NFC Tools* on Android or iOS):
   *Write* → *Add a record* → *URL* → paste → hold the phone over the tag.
3. Lock the tag (*Other* → *Lock tag*) so nobody can overwrite it. Locking is
   permanent.
4. Test it: tap with a phone while the window is open.

A tag only works for the event it was written for. For a monthly meetup,
write a new tag (or rewrite an unlocked one) each time, or keep a set of
tags per event.

iPhones read NFC URLs from the lock screen without any app. Android needs NFC
turned on.
