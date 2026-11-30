/**
 * SIMPATIK Google Forms result webhook.
 * Install an onFormSubmit trigger for each Google Form quiz.
 * Script Properties (never hard-code secrets):
 *   SUPABASE_WEBHOOK_URL = https://<project>.supabase.co/functions/v1/google-form-webhook
 *   SIMPATIK_WEBHOOK_SECRET = same secret configured in Supabase Edge Function secrets
 *   TOKEN_ITEM_TITLE = optional exact/partial title for the prefilled participant token field
 */
function onFormSubmit(e) {
  if (!e || !e.response) throw new Error('Trigger harus berasal dari Google Form submit.');
  const response = e.response;
  const formId = response.getFormId();
  const responseId = response.getId();
  const properties = PropertiesService.getScriptProperties();
  const webhookUrl = properties.getProperty('SUPABASE_WEBHOOK_URL');
  const secret = properties.getProperty('SIMPATIK_WEBHOOK_SECRET');
  if (!webhookUrl || !secret) throw new Error('Script Properties webhook belum diisi.');

  const tokenTitle = (properties.getProperty('TOKEN_ITEM_TITLE') || 'token peserta').toLowerCase();
  let token = '';
  response.getItemResponses().forEach(function(itemResponse) {
    const item = itemResponse.getItem();
    const title = String(item.getTitle() || '').toLowerCase();
    const value = String(itemResponse.getResponse() || '').trim();
    if (!token && (title.indexOf(tokenTitle) >= 0 || /^[a-f0-9]{64}$/i.test(value))) token = value;
  });
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) throw new Error('Token peserta tidak ditemukan pada jawaban form.');

  const gradedResponses = response.getGradableItemResponses();
  let score = 0;
  let total = 0;
  gradedResponses.forEach(function(graded) {
    const earned = Number(graded.getScore());
    if (Number.isFinite(earned)) score += earned;
    try {
      const possible = Number(graded.getItem().getPoints());
      if (Number.isFinite(possible) && possible > 0) total += possible;
    } catch (err) {
      // Non-quiz items do not contribute to the possible score.
    }
  });
  if (!Number.isFinite(score) || !Number.isFinite(total) || total <= 0) throw new Error('Form belum memiliki skor kuis yang dapat dihitung.');

  const payload = { formId: formId, responseId: responseId, token: token, score: score, total: total, submittedAt: response.getTimestamp().toISOString() };
  const result = UrlFetchApp.fetch(webhookUrl, {
    method: 'post', contentType: 'application/json',
    headers: { 'x-simpatik-webhook-secret': secret }, payload: JSON.stringify(payload), muteHttpExceptions: true
  });
  const code = result.getResponseCode();
  if (code < 200 || code >= 300) throw new Error('Webhook SIMPATIK gagal (' + code + '). ' + result.getContentText());
  return result.getContentText();
}

function testWebhookConfiguration() {
  const p = PropertiesService.getScriptProperties();
  const url = p.getProperty('SUPABASE_WEBHOOK_URL');
  const secret = p.getProperty('SIMPATIK_WEBHOOK_SECRET');
  if (!url || !secret) throw new Error('Isi SUPABASE_WEBHOOK_URL dan SIMPATIK_WEBHOOK_SECRET pada Script Properties.');
  Logger.log('Webhook URL tersedia; secret tidak ditampilkan.');
}

function installFormSubmitTrigger() {
  const form = FormApp.getActiveForm();
  if (!form) throw new Error('Script harus terikat pada Google Form.');
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'onFormSubmit').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('onFormSubmit').forForm(form).onFormSubmit().create();
  Logger.log('Trigger onFormSubmit terpasang untuk Form ID ' + form.getId());
}
