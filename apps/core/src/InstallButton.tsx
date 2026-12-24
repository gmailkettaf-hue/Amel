import { useEffect, useState } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export default function InstallButton() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [installError, setInstallError] = useState<string | null>(null);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setHelpOpen(false);
      setInstallError(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    setInstalled(window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const handleInstall = async () => {
    setInstallError(null);
    if (!installPrompt) {
      setHelpOpen((open) => !open);
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
        setHelpOpen(false);
      } else {
        setHelpOpen(true);
      }
      setInstallPrompt(null);
    } catch {
      setInstallPrompt(null);
      setHelpOpen(false);
      setInstallError("تعذر بدء التثبيت من المتصفح. يمكنك استخدام قائمة المتصفح لإضافة أمال إلى الشاشة الرئيسية.");
    }
  };

  return (
    <div className="install-wrap">
      <button className="install-button" type="button" onClick={handleInstall} disabled={installed} aria-expanded={helpOpen} aria-controls="install-help">
        <span className="install-icon" aria-hidden="true">↓</span>
        <span>{installed ? "التطبيق مثبت" : "تثبيت التطبيق"}</span>
      </button>
      {installError && <p className="install-error" role="alert">{installError}</p>}
      {helpOpen && !installed && (
        <div id="install-help" className="install-help" role="status">
          <strong>أضف أمال إلى هاتفك</strong>
          <p>من قائمة المتصفح (⋮) اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»، ثم أكد الإضافة.</p>
          <button type="button" onClick={() => setHelpOpen(false)}>حسناً</button>
        </div>
      )}
    </div>
  );
}
