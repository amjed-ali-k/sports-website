import { Link } from "react-router-dom";
import { Button } from "@sports/ui";
import { SectionHeading } from "@/components/page";

export const GroupItemReportsPage = () => (
  <>
    <SectionHeading title="Reports" />
    <div className="flex flex-wrap gap-3">
      <Button size="lg" asChild>
        <Link to="registration">Entry list</Link>
      </Button>
      <Button size="lg" asChild>
        <Link to="results">Results</Link>
      </Button>
    </div>
  </>
);
