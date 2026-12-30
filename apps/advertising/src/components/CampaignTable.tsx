import type { Campaign } from "../types";
import { date, money, statusLabels } from "./advertisingFormatters";

type CampaignTableProps = {
  items: Campaign[];
  onSelect: (id: string) => void;
};

export default function CampaignTable({ items, onSelect }: CampaignTableProps) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>الحملة</th>
            <th>الهدف</th>
            <th>الميزانية المخططة</th>
            <th>الحالة</th>
            <th>الفترة</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>{item.name}</td>
              <td>{item.objective}</td>
              <td>{money(item.budget_minor)}</td>
              <td>
                <span className={`status-pill status-${item.status}`}>
                  {statusLabels[item.status] ?? item.status}
                </span>
                {item.review_note && <small className="table-subtitle">{item.review_note}</small>}
              </td>
              <td>{date(item.starts_at)} – {date(item.ends_at)}</td>
              <td>
                <button type="button" className="table-action" onClick={() => onSelect(item.id)}>
                  فتح
                </button>
              </td>
            </tr>
          ))}
          {items.length === 0 && (
            <tr>
              <td colSpan={6}>لا توجد حملات بعد. أنشئ أول حملة من قسم الحملات.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
