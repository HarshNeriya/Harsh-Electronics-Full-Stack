import PageTitle from "../components/PageTitle";
import RepairServices from "../components/RepairServices";
export default function Services() {
  return (
    <div className="wrap">
      <PageTitle
        title="Repair Services"
        description="LED, LCD, Smart and Android TV diagnosis and repair in Jodhpur."
      />
      <RepairServices all />
    </div>
  );
}
