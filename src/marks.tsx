import {ChartNoAxesColumn, FileText, CalendarDays, Folder, Film, ListChecks, Mail, Phone, Users} from 'lucide-react';

const marks = {
  chart: ChartNoAxesColumn, sheet: FileText, calendar: CalendarDays, folder: Folder, video: Film,
  tasks: ListChecks, mail: Mail, phone: Phone, people: Users,
};
export type Mark = keyof typeof marks;
export function MarkIcon({name}: {name: Mark}) {
  const Icon = marks[name];
  return <Icon className="mark" size={22} strokeWidth={1.65} aria-hidden="true"/>;
}
