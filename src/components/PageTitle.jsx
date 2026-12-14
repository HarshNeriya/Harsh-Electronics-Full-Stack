import { Link } from "react-router-dom";
export default function PageTitle({ title, description }) {
  return (
    <div className="page-title">
      <nav aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{title}</span>
      </nav>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
  );
}
