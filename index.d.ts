export type Inputs = {
  invested: number
  cash: number
  debt: number
  monthly: number
  goal: number
  rateBps: number
  years: number
}
export type Plan = Inputs & {
  required: number
  extra: number
  onTrack: boolean
  alternativeYears: number
  alternative: number
  rows: Array<{year: number, current: number, planned: number}>
}
export type Fields = Record<'invested' | 'cash' | 'debt' | 'monthly' | 'goal' | 'rate' | 'years', string>
export function investmentGoal(input: Inputs): Plan
export function fromFields(fields: Fields): Plan
export function goalCsv(plan: Plan): string
export function scenarioChanges(current: Plan, pinned?: Plan): Array<{
  label: string; unit: string; before: number | null; value: number | null; change: number | null
}>
