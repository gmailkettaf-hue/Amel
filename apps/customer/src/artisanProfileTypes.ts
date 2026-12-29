export type Artisan = { user_id:string; display_name:string; bio:string|null; commune:string; years_experience:number; is_available:number; is_showcase:number };
export type Offering = { offering_id:string; title:string; description:string|null; price_min:number|null; price_max:number|null; price_type:string };
export type PortfolioItem = { id:string; artisan_id:string; media_type:"image"|"video"; media_url:string; position:number; like_count:number; comment_count:number };
export type PortfolioComment = { id:string; user_id:string; display_name:string; body:string; created_at:number };
