import { buildFaqJsonLd } from '@/components/admin/faqs/faqModel';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Skeleton } from '@/components/ui/skeleton';
import { useProductFaqs } from '@/hooks/products/useProductFaqs';

interface Props {
  productId: string;
  categoryId: string | null;
}

/** Bloco "Perguntas frequentes" da PDP, com o JSON-LD FAQPage das mesmas perguntas. */
export function ProductFaqSection({ productId, categoryId }: Props) {
  const { data, isLoading, isError } = useProductFaqs(productId, categoryId);

  if (isLoading) return <Skeleton className="h-24 w-full" data-testid="product-faq-loading" />;
  if (isError || !data || data.length === 0) return null;

  const jsonLd = buildFaqJsonLd(data);

  return (
    <section aria-labelledby="product-faq-title" data-testid="product-faq">
      {jsonLd && <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>}
      <h2 id="product-faq-title" className="mb-3 font-display text-lg font-semibold">
        Perguntas frequentes
      </h2>
      <Accordion type="multiple" className="w-full">
        {data.map((faq) => (
          <AccordionItem key={faq.id} value={faq.id}>
            <AccordionTrigger className="text-left">{faq.question}</AccordionTrigger>
            <AccordionContent className="whitespace-pre-line text-muted-foreground">
              {faq.answer}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
