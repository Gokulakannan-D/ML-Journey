# One shared copy for phone and laptop

Free. About 15 minutes, once. After this:

- the phone and the laptop show the same progress;
- only you, signed in, can check in, log, tick or change the plan;
- anyone with the link sees the dashboard but cannot change anything.

The database is Firebase Firestore (Google), free "Spark" plan. It does not pause when you take a break.

## 1. Make the project

1. Open https://console.firebase.google.com and sign in with your **personal** Google account.
2. **Create a project**. Name: `ml-journey`. Google Analytics: **off**. Create.

## 2. Make the database

1. Left menu: **Build → Firestore Database → Create database**.
2. Edition: **Standard**. Location: **asia-south1 (Mumbai)**. Mode: **production**. Create.

## 3. Make your sign-in

1. Left menu: **Build → Authentication → Get started**.
2. **Sign-in method → Email/Password → Enable** (only the first switch) → Save.
3. **Users → Add user**: your email and a **new** password (not your Google password). Add.
4. In the users list, copy your **User UID** (a long code).
5. **Settings → User actions**: untick **Enable create (sign-up)**. Save. Now nobody else can make an account.

## 4. Lock the database: everyone reads, only you write

1. **Firestore Database → Rules**. Delete everything there and paste this:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{coll}/{id} {
      allow read: if coll in ['ticks', 'days', 'cards', 'caps'];
      allow write: if request.auth != null
                   && request.auth.uid == 'PASTE-YOUR-UID-HERE'
                   && coll in ['ticks', 'days', 'cards', 'caps'];
    }
  }
}
```

2. Put your User UID in place of `PASTE-YOUR-UID-HERE` (keep the quotes). **Publish**.

## 5. Connect the website

1. Gear icon → **Project settings → General → Your apps → Web** (the `</>` button).
2. Nickname: `ml-journey-site`. Do not tick Hosting. **Register app**.
3. It shows `firebaseConfig`. Copy two values: `apiKey` and `projectId`.
4. Open `sync-config.js` in this folder. Paste them between the quotes. Save.
   These two values are public by design. The rules in step 4 are the lock.
5. Push (git add, commit, push). Wait about a minute.

## 6. Move your progress in (once)

1. **On the phone** (it has your newest logs): open the app → Settings → **Owner sign-in** → sign in.
2. Press **Send this device's old progress up** → Yes.
3. On the laptop: open the site → Settings → sign in. Done: both show the same.
4. Anything you logged only on your other, hosted copy of the page: there, Settings → **Copy my data**; on the website, Settings → **Bring data in** → paste → Yes.

## If something goes wrong

- "That email or password is not right": check step 3.
- You are signed in but the header says **View only**: the UID in step 4 does not match. Copy it again, Publish.
- No internet: your changes stay on the device and are sent when you are back online.
- To switch sync off: empty the two values in `sync-config.js` and push. Each browser keeps its own copy again.
