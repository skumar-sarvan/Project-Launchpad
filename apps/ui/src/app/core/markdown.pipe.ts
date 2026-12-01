import { Pipe, PipeTransform } from '@angular/core';
import { marked } from 'marked';

/** Turns Markdown into HTML. Angular sanitises it again when it is bound to [innerHTML]. */
@Pipe({ name: 'md' })
export class MarkdownPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value) return '';
    return marked.parse(value, { async: false, gfm: true, breaks: false }) as string;
  }
}
