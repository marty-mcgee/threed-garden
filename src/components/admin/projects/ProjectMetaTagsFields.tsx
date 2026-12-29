'use client';

import { FileCode2 } from 'lucide-react';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Card, CardHeader, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { defaultMetaTags, metaTagNames, type AppMetaTags, type MetaTagName } from '@/libraries/config/meta-tags';

const projectMetaTagNames = metaTagNames.filter(name => name !== 'title');

export function ProjectMetaTagsFields({ value, onChange, disabled }: {
  value: AppMetaTags;
  onChange: (value: AppMetaTags) => void;
  disabled: boolean;
}) {
  const update = (index: number, patch: Partial<AppMetaTags['tags'][number]>) => onChange({
    ...value,
    tags: value.tags.map((tag, i) => i === index ? { ...tag, ...patch } : tag),
  });
  const control = 'min-h-9 w-full min-w-0 rounded-md border bg-background px-2 py-1 text-sm [@media(pointer:coarse)]:min-h-11';
  return <Card className="project-edit-meta min-w-0 gap-0 overflow-hidden border-t-2 border-t-amber-500/60 py-0">
    <CardHeader className="px-4 pb-1 pt-3">
      <div className="flex items-center gap-1">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <FileCode2 aria-hidden="true" className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
          HTML &amp; SEO: Project Meta Tags
        </h2>
        <ModelFieldHelp label="Project Meta Tags">
          <div className="max-w-xs space-y-2">
            <p>Override App-wide defaults for this Project's Scene page. Unlisted or blank tags inherit App Settings and built-in defaults. Disable or clear to inherit all App defaults.</p>
            <p>Project privacy and ownership are unchanged. Private or inactive Projects do not expose these tags to other viewers. Reload the Project Scene URL after saving to inspect its HTML source.</p>
          </div>
        </ModelFieldHelp>
      </div>
    </CardHeader>
    <CardContent className="px-4 pb-4">
      <fieldset disabled={disabled} className="min-w-0 space-y-2">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.enabled} onChange={event => onChange({ ...value, enabled: event.target.checked })} />Enable Project Meta Tags</label>
        {value.tags.map((tag, index) => <div key={index} className="grid min-w-0 gap-2 rounded border p-2">
          <select aria-label={`Project Meta Tag ${index + 1}`} className={control} value={tag.name} onChange={event => update(index, { name: event.target.value as MetaTagName, content: '' })}>
            {projectMetaTagNames.map(name => <option key={name} disabled={value.tags.some((row, i) => i !== index && row.name === name)}>{name}</option>)}
          </select>
          {tag.name === 'robots' || tag.name === 'twitter:card' ? <select aria-label={`Project Content for ${tag.name}`} className={control} value={tag.content} onChange={event => update(index, { content: event.target.value })}>
            <option value="">Select a Value</option>
            {(tag.name === 'robots' ? ['index, follow', 'noindex, follow', 'noindex, nofollow'] : ['summary', 'summary_large_image']).map(content => <option key={content}>{content}</option>)}
          </select> : <input aria-label={`Project Content for ${tag.name}`} maxLength={2000} className={control} value={tag.content} placeholder={tag.name.endsWith(':image') ? 'https://example.com/image.png' : 'Project Meta Tag content'} onChange={event => update(index, { content: event.target.value })} />}
          <Button type="button" variant="outline" size="sm" onClick={() => onChange({ ...value, tags: value.tags.filter((_, i) => i !== index) })}>Remove {tag.name}</Button>
        </div>)}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={projectMetaTagNames.every(name => value.tags.some(tag => tag.name === name))} onClick={() => {
            const name = projectMetaTagNames.find(name => !value.tags.some(tag => tag.name === name));
            if (name) onChange({ ...value, tags: [...value.tags, { name, content: '' }] });
          }}>Add Project Meta Tag</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onChange({ ...defaultMetaTags(), revision: value.revision })}>Clear Project Meta Tags</Button>
        </div>
      </fieldset>
    </CardContent>
  </Card>;
}
