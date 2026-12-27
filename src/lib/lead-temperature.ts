export const LEAD_TEMPERATURES = ['hot', 'warm', 'cold', 'bogus'] as const;
export type LeadTemperature = (typeof LEAD_TEMPERATURES)[number];
export type LeadTemperatureFilter = 'all' | 'unclassified' | LeadTemperature;

export const LEAD_TEMPERATURE_LABELS: Record<LeadTemperature, string> = {
  hot: 'Hot',
  warm: 'Warm',
  cold: 'Cold',
  bogus: 'Bogus',
};

export const isLeadTemperature = (value: unknown): value is LeadTemperature =>
  typeof value === 'string' && LEAD_TEMPERATURES.includes(value as LeadTemperature);

export const leadTemperatureLabel = (value?: LeadTemperature | null) =>
  value ? LEAD_TEMPERATURE_LABELS[value] : 'Unclassified';

export const leadTemperatureRank = (value?: LeadTemperature | null) =>
  value === 'hot' ? 0 : value === 'warm' ? 1 : value === 'cold' ? 2 : value === 'bogus' ? 4 : 3;

export const matchesLeadTemperature = (
  lead: { temperature?: LeadTemperature | null },
  filter: LeadTemperatureFilter,
) => filter === 'all' || (filter === 'unclassified' ? !lead.temperature : lead.temperature === filter);
