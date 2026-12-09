export type AdLeadProvider = 'google-ads' | 'meta-ads';
export type AdLead = {
    name: string;
    email: string;
    phone: string;
    company: string;
    machineInterest: string;
    campaignId: string;
    formId: string;
    message: string;
};
export const cleanLeadText = (value: unknown, limit = 500) => typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit) : '';
export const leadProviderId = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : cleanLeadText(value, 200);
export const leadRecord = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const fieldKey = (value: unknown) => cleanLeadText(value, 120).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
export function normalizeAdLead(fields: Map<string, string>, details: {
    campaignId?: string;
    formId?: string;
    description: string;
}): AdLead {
    const submittedName = fields.get('full_name') || [fields.get('first_name'), fields.get('last_name')].filter(Boolean).join(' ');
    const email = fields.get('email') || fields.get('email_address') || '';
    const phone = fields.get('phone_number') || fields.get('phone') || '';
    if (!email && !phone)
        throw new Error('Lead must include a contact method.');
    const name = submittedName || email || phone;
    const productDetails = Array.from(fields.entries()).filter(([key]) => /(product|machine|interest)/.test(key) && !['interest_level', 'machine_interest'].includes(key)).map(([key, value]) => `${key.replace(/_/g, ' ')}: ${value}`);
    const excluded = new Set(['full_name', 'first_name', 'last_name', 'email', 'email_address', 'phone', 'phone_number', 'company_name', 'company', 'machine_interest']);
    return {
        name: cleanLeadText(name, 200), email: cleanLeadText(email, 200), phone: cleanLeadText(phone, 50), company: fields.get('company_name') || fields.get('company') || '',
        machineInterest: fields.get('machine_interest') || productDetails.join('; ').slice(0, 300),
        campaignId: details.campaignId || '', formId: details.formId || '',
        message: [details.description, ...Array.from(fields.entries()).filter(([key]) => !excluded.has(key)).map(([key, value]) => `${key.replace(/_/g, ' ')}: ${value}`)].join('\n').slice(0, 4000),
    };
}
export function googleWebhookLead(payload: Record<string, unknown>): AdLead {
    const fields = new Map<string, string>();
    for (const raw of Array.isArray(payload.user_column_data) ? payload.user_column_data : []) {
        const item = leadRecord(raw);
        const key = fieldKey(item.column_id || item.column_name);
        const value = cleanLeadText(item.string_value || item.column_value, 1000);
        if (key && value)
            fields.set(key, value);
    }
    const campaignId = leadProviderId(payload.campaign_id), formId = leadProviderId(payload.form_id);
    return normalizeAdLead(fields, { campaignId, formId, description: `Google Ads lead form ${formId}; campaign ${campaignId}.` });
}
export function googleApiLead(row: Record<string, unknown>): {
    externalId: string;
    lead: AdLead;
} {
    const data = leadRecord(row.leadFormSubmissionData);
    const externalId = leadProviderId(data.id);
    if (!externalId)
        throw new Error('Google returned a lead without its provider ID.');
    const fields = new Map<string, string>();
    for (const raw of Array.isArray(data.leadFormSubmissionFields) ? data.leadFormSubmissionFields : []) {
        const field = leadRecord(raw);
        const key = fieldKey(field.fieldType), value = cleanLeadText(field.fieldValue, 1000);
        if (key && value)
            fields.set(key, value);
    }
    for (const raw of Array.isArray(data.customLeadFormSubmissionFields) ? data.customLeadFormSubmissionFields : []) {
        const field = leadRecord(raw);
        const key = fieldKey(field.questionText), value = cleanLeadText(field.fieldValue, 1000);
        if (key && value)
            fields.set(key, value);
    }
    const campaignId = cleanLeadText(data.campaign, 200).split('/').pop() || '', formId = cleanLeadText(data.asset, 200).split('/').pop() || '';
    return { externalId, lead: normalizeAdLead(fields, { campaignId, formId, description: `Google Ads lead form ${formId}; campaign ${campaignId}.` }) };
}
