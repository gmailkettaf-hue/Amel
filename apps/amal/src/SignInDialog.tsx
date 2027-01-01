import {
  AmalBrandMark,
  EmailPasswordLogin,
  SocialAuthButtons,
  type AmalSession,
} from "@amal/ui";

export default function SignInDialog(props: {
  authLoading: boolean;
  onAuthenticated: (session: AmalSession) => void;
  onClose: () => void;
}) {
  return (
    <div className="android-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) props.onClose(); }}>
      <section className="android-auth glass-dialog" role="dialog" aria-modal="true" aria-label="تسجيل الدخول إلى أمال">
        <button className="android-close" type="button" onClick={props.onClose} aria-label="إغلاق">×</button>
        <span className="android-auth-mark"><AmalBrandMark size={27} /></span>
        <h2>مرحباً بك في أمال</h2>
        <p>سجّل الدخول لمتابعة طلباتك والتواصل مع الحرفيين.</p>
        {props.authLoading ? <p role="status">جارٍ التحقق من الجلسة…</p> : null}
        <EmailPasswordLogin roles={["customer"]} onAuthenticated={props.onAuthenticated} />
        <SocialAuthButtons roles={[]} providers={["google"]} onAuthenticated={props.onAuthenticated} />
      </section>
    </div>
  );
}
