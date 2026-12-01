export const farmTopics = ['expenses', 'supplies', 'equipment', 'areas'] as const
export type FarmTopic = (typeof farmTopics)[number]
export function isFarmTopic(topic: string): topic is FarmTopic {
  return farmTopics.some((value) => value === topic)
}
export const farmPaths = {
  expenses: 'granja/gastos-directos.json',
  supplies: 'granja/insumos.json',
  equipment: 'granja/equipamiento.json',
  areas: 'granja/areas.json',
}
