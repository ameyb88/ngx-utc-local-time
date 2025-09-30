import { Pipe, PipeTransform } from '@angular/core';
import { formatLocal, getUserTimeZone, type FormatOptions } from '../core';

/** Usage: {{ utcIso | utcToLocal:{ dateStyle:'medium', timeStyle:'short' } }} */
@Pipe({ name: 'utcToLocal', standalone: true, pure: true })
export class UtcToLocalPipe implements PipeTransform {
  transform(utcIso: string | Date, options: FormatOptions = {}): string {
    if (!utcIso) return '';
    const zone = options.timeZone || getUserTimeZone();
    return formatLocal(utcIso, { ...options, timeZone: zone });
  }
}
