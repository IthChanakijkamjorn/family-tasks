# 📋 งานบ้าน: Family Task Board

You speak a task in Thai, and it shows up on every screen (wall tablet + phones). It stays there until someone taps **✅ เสร็จแล้ว**.

## Features
- 🎤 Thai voice input (`th-TH`). Works in **Chrome** (Android, PC, Mac) and **Safari** on iPhone/iPad.
- ⌨️ You can also type tasks.
- 👨‍👩‍👧 Assign a task to a family member (edit names in `config.js`).
- ✅ Tap Finish to move a task to "เสร็จแล้ววันนี้". ↩️ undoes it.
- 🟨 Tasks older than 1 day get a yellow edge.
- 🔊 Read a task aloud in Thai.
- 🖥️ Big-screen mode for the wall tablet.
- ☁️ Syncs live across devices with Firebase (free). Without it, tasks are saved on that one device.
- 🧹 Tasks finished more than 7 days ago are deleted automatically (change `KEEP_DAYS` in `app.js`). Unfinished tasks are never deleted.

## Cost: free
Firebase's free **Spark** plan needs no credit card. Its limits are 1 GB of storage, 50,000 reads/day and 20,000 writes/day, which is far more than a family uses (roughly 100 tasks ≈ 50 KB). If you ever go over, it stops working until the next day; it never charges you.

## 1. Try it locally
```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## 2. Turn on sync (Firebase, free, about 5 minutes)
1. Go to https://console.firebase.google.com → **Add project**.
2. **Build → Firestore Database → Create database** (pick region `asia-southeast1`, production mode).
3. In the **Rules** tab, paste the contents of `firestore.rules` and click **Publish**.
4. **Project settings ⚙️ → Your apps → Web (</>)**, register the app, and copy the `firebaseConfig` object.
5. Paste it into `config.js`:
   ```js
   window.FIREBASE_CONFIG = { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." };
   ```

## 3. Put it online (free, needed for the microphone on phones)
The mic only works over **https**. The easiest option is GitHub Pages: push this folder to a repo, then go to **Settings → Pages → Deploy from branch `main`**.

## 4. Connect the family
Open the site once. The URL will get a code: `...?family=abc123...`.
**Send that exact link** to everyone (LINE works) and open it on the wall tablet.
Everyone with the same link sees the same list. Keep the link private, because anyone who has it can edit the list.

Tip: on each phone, use the browser's **Add to Home Screen** so it opens like an app.
