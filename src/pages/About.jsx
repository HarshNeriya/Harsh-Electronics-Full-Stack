import PageTitle from "../components/PageTitle";
import { Workshop } from "./Home";
export default function About() {
  return (
    <div className="wrap">
      <PageTitle
        title="About Harsh Electronics"
        description="Expert TV repair. Quality spare parts. Trusted service."
      />
      <Workshop />
    </div>
  );
}
