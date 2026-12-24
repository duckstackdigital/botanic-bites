export type SlipProps = {
  storeName: string;
  orderNumber: string;
  date: string;
  name: string;
  phone: string;
  addressLines: string[];
  shippingName: string;
  note: string;
  items: { id: string; title: string; variant_title: string; sku: string; quantity: number }[];
};

/** Hidden on screen; the only thing that prints. */
export function PackingSlip(props: SlipProps) {
  return (
    <section className="hidden text-sm print:block" aria-label="Packing slip">
      <header className="flex items-start justify-between border-b pb-3">
        <p className="font-heading text-lg font-medium">{props.storeName}</p>
        <p className="text-right">
          <strong className="block text-lg">{props.orderNumber}</strong>
          {props.date}
        </p>
      </header>
      <div className="grid grid-cols-2 gap-6 py-4">
        <address className="not-italic">
          <strong className="block">{props.name}</strong>
          {props.addressLines.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
          <span className="block">{props.phone}</span>
        </address>
        <p>
          <strong className="block">Shipping</strong>
          {props.shippingName}
        </p>
      </div>
      <table className="w-full text-left">
        <thead>
          <tr className="border-b">
            <th className="w-12 py-1">Qty</th>
            <th className="py-1">Item</th>
            <th className="py-1">SKU</th>
            <th className="w-16 py-1 text-right">Packed</th>
          </tr>
        </thead>
        <tbody>
          {props.items.map((item) => (
            <tr key={item.id} className="break-inside-avoid border-b">
              <td className="py-2 text-lg font-bold">{item.quantity}</td>
              <td className="py-2">
                {item.title}
                {item.variant_title && item.variant_title !== "Default" && `, ${item.variant_title}`}
              </td>
              <td className="py-2">{item.sku}</td>
              <td className="py-2">
                <span className="ml-auto block size-4 border" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {props.note && (
        <p className="pt-4">
          <strong>Customer note:</strong> {props.note}
        </p>
      )}
    </section>
  );
}
