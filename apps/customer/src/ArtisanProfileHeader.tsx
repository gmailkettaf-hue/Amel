import { Link } from "react-router-dom";

export default function ArtisanProfileHeader() {
  return <header className="topbar"><Link className="brand" to="/">أمال<span>.</span></Link><nav><Link to="/">اكتشف الحرفيين</Link><a href="/#request">اطلب خدمة</a></nav><span className="location">سطيف، الجزائر</span></header>;
}
