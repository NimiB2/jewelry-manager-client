import { Section, SectionAccordion } from '../settings/Section'
import { CheckView } from './CheckView'
import { Bank, BooksSettingsCard, Categories, FreshStartCard } from './FinanceSettingsCards'
import { RecurringView } from './RecurringView'
import { SuppliersView } from './SuppliersView'

const nothing = () => {}

// Settings ← כספים: what she sets once and rarely touches. One row open at a time.
export function FinanceSettings() {
  return (
    <SectionAccordion>
      <Section title="ספקים">
        <SuppliersView />
      </Section>
      <Section title="תשלומים קבועים">
        <RecurringView reloadKey={0} onChanged={nothing} />
      </Section>
      <Section title="קטגוריות של הוצאות">
        <Categories reloadKey={0} />
      </Section>
      <Section title="מע״מ וכרית ביטחון">
        <BooksSettingsCard />
      </Section>
      <Section title="התחלה נקייה של ההוצאות">
        <FreshStartCard />
      </Section>
      <Section title="בנק, אשראי ורייזאפ">
        <Bank onDone={nothing} />
      </Section>
      <Section title="בדיקת המעבר לספרים החדשים">
        <CheckView />
      </Section>
    </SectionAccordion>
  )
}
