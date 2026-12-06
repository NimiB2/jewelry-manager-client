import { ConversionRatiosTable } from './ConversionRatiosTable'
import { CollectionsForm } from './CollectionsForm'
import { PreparationStagesForm } from './PreparationStagesForm'
import { EmployeesTable } from './EmployeesTable'
import { DiscountPresetsForm } from './DiscountPresetsForm'
import { ProductAdditionsForm, type ProductAdditionType } from './ProductAdditionsForm'
import { TestOrderPrefixForm } from './TestOrderPrefixForm'
import { NotificationsCard } from './NotificationsCard'
import { NamedListForm } from './NamedListForm'
import { SectionAccordion, SectionGroupTitle } from './Section'

type PersonalSettingsPageProps = {
  taskCategories: string[]
  preparationStages: string[]
  productAdditionTypes: ProductAdditionType[]
  discountPresets: number[]
  testOrderPrefix: string
}

// The expense categories and the suppliers live in the books (כספים ← רואה חשבון, ספקים).
// Closed rows in three groups, one open at a time, so the page stays short however long a list gets.
export function PersonalSettingsPage({
  taskCategories,
  preparationStages,
  productAdditionTypes,
  discountPresets,
  testOrderPrefix,
}: PersonalSettingsPageProps) {
  return (
    <SectionAccordion>
      <SectionGroupTitle>הזמנות ומוצרים</SectionGroupTitle>
      <CollectionsForm />
      <PreparationStagesForm initialStages={preparationStages} />
      <ProductAdditionsForm initialTypes={productAdditionTypes} />
      <ConversionRatiosTable />
      <DiscountPresetsForm initialPercents={discountPresets} />
      <TestOrderPrefixForm initialPrefix={testOrderPrefix} />

      <SectionGroupTitle>כללי</SectionGroupTitle>
      <NotificationsCard />
      <NamedListForm
        field="taskCategories"
        title="קטגוריות משימות"
        description="הקטגוריות שאפשר לשייך להן משימה כללית, למשל שיווק, חומרים."
        placeholder="לדוגמה: שיווק"
        addLabel="+ הוספת קטגוריה"
        initialNames={taskCategories}
      />
      <EmployeesTable />
    </SectionAccordion>
  )
}
