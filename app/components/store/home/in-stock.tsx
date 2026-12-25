import { Link } from "react-router";
import { Button } from "~/components/ui/button";
import type { CatalogCard } from "../catalog.server";
import { ProductGrid } from "../product-card";
import { SectionHeading } from "./section-heading";

export function InStock({ products, total }: { products: CatalogCard[]; total: number }) {
  return (
    <section className="container-page pt-8 pb-14 lg:pt-10 lg:pb-20">
      <div className="border-t pt-14 lg:pt-20">
        <SectionHeading
          title="In stock now"
          text="We grow in small batches. Once a plant sells out, you wait for the next ones to grow up."
        />
        <ProductGrid products={products} eagerCount={0} />
        {total > products.length && (
          <div className="mt-12 text-center">
            <Button asChild size="lg" className="h-13 w-full px-8 sm:w-auto">
              <Link to="/collections/shop-all">Shop everything in stock</Link>
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
