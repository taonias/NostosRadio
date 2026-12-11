# Local Development & Debugging Guide (Windows PC)

Step-by-step instructions for running and debugging the Nostos Radio 100.6 backend and mobile app locally on a Windows PC.

---

## 1. Start the Backend & PostgreSQL

### Option A: Docker (quickest)

1. Open PowerShell in `backend/`:
   ```powershell
   cd backend
   ```
2. Ensure `backend/.env` exists (copy from `backend/.env.example` if needed) and set a 32+ character `JWT_SIGNING_KEY`.
3. Start PostgreSQL 17 and the API:
   ```powershell
   docker compose up -d --build
   ```
4. Verify:
   - Health check: `http://localhost:8080/health/ready` → `Healthy`
   - Interactive API docs: `http://localhost:8080/scalar`
5. Stop when done:
   ```powershell
   docker compose down        # add -v to also wipe the database volume
   ```

### Option B: Run API from source (for C# breakpoints & fast reloads)

1. Start only the PostgreSQL container (exposed on `127.0.0.1:5440`):
   ```powershell
   cd backend
   docker compose up -d db
   ```
2. Run the API directly (listens on `http://0.0.0.0:5080`, configured in `backend/src/Nostos.Api/Properties/launchSettings.json`):
   ```powershell
   dotnet run --project src/Nostos.Api
   ```
   To debug with breakpoints, open `backend/NostosRadio.slnx` in Visual Studio, Rider, or VS Code (with C# Dev Kit) and press **F5**.

---

## 2. Run the Mobile App

Because the app uses native modules (`expo-audio` background playback, `expo-notifications`, `expo-apple-authentication`), **Expo Go cannot run all features**. Choose the workflow that matches what you are testing:

### Option A: Android Emulator on your PC (full native features & audio)

1. **Install prerequisites:**
   - Install **Android Studio** (includes Android SDK and Emulator).
   - Install **JDK 17** (e.g., Eclipse Temurin).
   - In Android Studio → **Settings → Languages & Frameworks → Android SDK**, install an Android SDK Platform (API 35/36) and **Android SDK Platform-Tools**.
   - In Android Studio → **Device Manager**, create and start a Virtual Device (e.g., Pixel 8).
   - Set environment variables:
     - `ANDROID_HOME` = `%LOCALAPPDATA%\Android\Sdk`
     - `JAVA_HOME` = path to your JDK 17 installation
     - Add `%ANDROID_HOME%\platform-tools` to `Path`.
2. **Create `mobile/.env.local`** pointing to your PC's API (`10.0.2.2` maps to your PC's `localhost` inside the Android emulator):
   ```env
   EXPO_PUBLIC_API_URL=http://10.0.2.2:8080
   ```
   *(Use `:5080` if you ran the API with `dotnet run`.)*
3. **Build and launch on the emulator:**
   ```powershell
   cd mobile
   npm install
   npx expo run:android
   ```
   The first run compiles the native Android app and installs it on the emulator. After that, Metro starts automatically and code edits hot-reload.

### Option B: Browser (fastest for UI & layout work)

1. Allow the web dev server origin in `backend/.env` so CORS doesn't block requests:
   ```env
   Cors__AllowedOrigins__0=http://localhost:8081
   ```
   Restart the API container (`docker compose up -d`).
2. Create `mobile/.env.local`:
   ```env
   EXPO_PUBLIC_API_URL=http://localhost:8080
   ```
3. Start Expo for web:
   ```powershell
   cd mobile
   npx expo start --web
   ```
4. Open `http://localhost:8081` and use Chrome/Edge DevTools (Device Toolbar for a phone viewport).
   - **Limitations:** Background audio, lock-screen controls, push notifications, and Apple Sign-In do not work in a browser.

### Option C: Physical Phone + PC Metro (no Android Studio required)

1. Find your PC's Wi-Fi IP (`ipconfig`) and allow inbound TCP on port `8080` (or `5080`) in Windows Firewall. Your phone must be on the same Wi-Fi network.
2. Create `mobile/.env.local`:
   ```env
   EXPO_PUBLIC_API_URL=http://<your-PC-Wi-Fi-IP>:8080
   ```
3. Build the development client once in the cloud via EAS:
   ```powershell
   cd mobile
   npm install
   npx eas-cli@latest login
   npx eas-cli@latest init
   npx eas-cli@latest build --profile development --platform android
   ```
   Download and install the APK on your Android phone (for iOS, use `--platform ios` with an Apple Developer account).
4. Start Metro on your PC and scan the QR code from the installed development app:
   ```powershell
   npx expo start --dev-client
   ```

---

## 3. Debugging

- **React Native DevTools:** While Metro is running, press **`j`** in the terminal to open React Native DevTools (console logs, JS breakpoints, React component tree, network inspector).
- **Reload / Dev Menu:** Press **`r`** in the Metro terminal to reload, or **`m`** to open the in-app Dev Menu.
- **Test Sign-In (no SMTP needed):** Use the review account configured in `backend/src/Nostos.Api/appsettings.Development.json` (or `backend/.env`):
  - Email: `review@nostosradio.gr`
  - Code: `123456` (or the value in `Auth__EmailCode__ReviewAccounts__0__Code`)
  - In Development, this account also has the **Admin** role.
- **Code quality checks:**
  ```powershell
  cd mobile
  npm run typecheck
  npm run lint
  npm run doctor
  ```
- **Backend tests (requires Docker for PostgreSQL Testcontainer):**
  ```powershell
  cd backend
  dotnet test
  ```

---

## Next Steps

When you are ready to host the backend and publish to the Apple App Store and Google Play Store, follow [`docs/DEPLOYMENT.md`](DEPLOYMENT.md).
