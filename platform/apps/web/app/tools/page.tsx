import type { Metadata } from 'next';
import ToolsClient from './ToolsClient';

export const metadata: Metadata = {
  title: 'კალკულატორები, ქვიზი და ლექსიკონი',
  description:
    'ხაზინის 7 კალკულატორი, 30-კითხვიანი ქვიზი და 44-ტერმინიანი ლექსიკონი: LCR, ნაღდი ფული, FX პოზიცია, სპრედი, ფორვარდი, სვოპი, ოფციონი.',
  alternates: { canonical: 'https://derivative.ge/tools' },
};

export default function ToolsPage() {
  return <ToolsClient />;
}
