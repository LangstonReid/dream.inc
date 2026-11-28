import { z } from 'zod';
import { checked, db, requireMember, rpc } from './client.js';
import { resolveScope } from './live.js';
import { resendTransport, type NotificationTransport } from '../notifications.js';
import { notificationSettings } from '../notification-settings.js';
import { eventEmailMark } from '../notification-templates.js';

const common = { eventId: z.string().min(1).max(200) };
export const memberInput = z.discriminatedUnion('operation', [
  z.object({ ...common, operation: z.literal('list') }).strict(),
  z.object({ ...common, operation: z.enum(['remove', 'reinvite']), personId: z.string().regex(/^(?:invitation:)?[0-9a-f-]{36}$/i) }).strict(),
  z.object({ ...common, operation: z.literal('invite'), email: z.string().trim().email().max(254).transform(s => s.toLowerCase()), name: z.string().trim().min(1).max(160) }).strict(),
]);
interface Delivery { deliveryId: string; invitationId: string; email: string; name: string; eventName: string; token: string }
const escape = (text: string) => text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export function invitationMail(invite: Delivery, settings: ReturnType<typeof notificationSettings>) {
  const url = new URL(`/i/${encodeURIComponent(invite.token)}`, settings.matchesUrl).href;
  const subject = `You’re invited to ${invite.eventName.replace(/[\r\n]/g, ' ')}`;
  const text = `Hi ${invite.name},\n\nYou’re invited to ${invite.eventName} on Dream. Share what you want and what you can offer to meet people who can help.\n\nJoin the community:\n${url}\n\nDream`;
  return { from: `Dream <${settings.from}>`, to: [invite.email], subject, text,
    html: `${eventEmailMark()}<div style="font-family:Arial,sans-serif;max-width:520px;color:#1d1107"><p>Hi ${escape(invite.name)},</p><p>You’re invited to ${escape(invite.eventName)} on Dream. Share what you want and what you can offer to meet people who can help.</p><p><a href="${escape(url)}" style="display:inline-block;background:#5a3fd6;color:#fff;padding:12px 20px;border-radius:24px;text-decoration:none">Join the community</a></p><p style="font-size:12px">Or open ${escape(url)}</p></div>` };
}
export async function manageCommunityMembers(actor: string, input: unknown, transport: NotificationTransport = resendTransport) {
  const value = memberInput.parse(input);
  const scope = await resolveScope(value.eventId, true);
  await requireMember(actor, scope.id, true);
  if (value.operation === 'list') return rpc('organizer_member_directory', { p_actor: actor, p_scope: scope.id });
  // Validate mail configuration before reserving an original invitation or resend.
  const settings = value.operation === 'remove' ? null : notificationSettings();
  const result = await rpc<Delivery | { removed: boolean }>('organizer_member_action', {
    p_actor: actor, p_scope: scope.id, p_operation: value.operation,
    p_person: 'personId' in value ? value.personId : null,
    p_email: 'email' in value ? value.email : null, p_name: 'name' in value ? value.name : null,
  });
  if (value.operation === 'remove') return result;
  const delivery = result as Delivery;
  try {
    const providerId = await transport(invitationMail(delivery, settings!), `dream-community-invitation-${delivery.deliveryId}`);
    checked(await db().from('community_invitation_deliveries').update({ status: 'submitted', provider_id: providerId }).eq('id', delivery.deliveryId));
    return { sent: true };
  } catch {
    checked(await db().from('community_invitation_deliveries').update({ status: 'failed' }).eq('id', delivery.deliveryId).eq('status', 'pending'));
    throw Error('The invitation could not be confirmed. Please try again in a minute.');
  }
}
