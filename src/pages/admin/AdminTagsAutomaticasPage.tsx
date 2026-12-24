import { Tags } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { AutoTagRulesManager } from '@/components/admin/auto-tag-rules';

export default function AdminTagsAutomaticasPage() {
  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6">
      <PageSEO title="Tags automáticas" noIndex />
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold">
          <Tags className="h-6 w-6" aria-hidden />
          Tags automáticas
        </h1>
      </header>
      <AutoTagRulesManager />
    </div>
  );
}
