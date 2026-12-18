// Notifications in the Partner app, for a partner and for a field executive (each has their own inbox): phone
// notifications (usePhonePush registers this phone for whoever is signed in, and a tap opens the order) and in-app
// notifications (a banner slides down when something new reaches the inbox while the app is open). Phone delivery
// needs this app's Firebase and EAS project set up; until then the banners and the inbox work on their own.
import { useEffect } from 'react';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { executiveApi, executiveKeys, notificationsApi, pushApi, staffKeys, staffOrdersApi, useExecutiveInbox, useStaffInbox } from '@fonzkart/api';
import { InAppNotifier, usePhonePush, type InboxItem, type PushData } from '@fonzkart/ui';
import { clearAlarmNotifications, setUpAlarmButtons } from './PickupAlarm';
import { ALERT_SOUNDS, useAlertSound } from './alertSound';
import { usePartnerSession } from './session';

export function PartnerNotifications() {
  const { session } = usePartnerSession();
  const client = useQueryClient();
  const isPartner = session.status === 'partner';
  const isExecutive = session.status === 'executive';
  const staffInbox = useStaffInbox(isPartner);
  const executiveInbox = useExecutiveInbox(isExecutive);
  const ownerId = isPartner ? session.user.id : isExecutive ? session.executive.id : null;
  const refresh = () => {
    void client.invalidateQueries({ queryKey: isExecutive ? executiveKeys.inbox : staffKeys.inbox });
    if (isPartner) void client.invalidateQueries({ queryKey: staffKeys.alarms }); // a ringing pickup: the alarm opens
  };

  useEffect(() => {
    void setUpAlarmButtons();
  }, []);

  // Accept or Pause pressed on a ringing pickup's notification.
  const answerAlarm = async (orderId: string, action: 'accept' | 'pause') => {
    try {
      if (action === 'accept') await staffOrdersApi.accept(orderId);
      else await staffOrdersApi.pauseAlarm(orderId);
      await clearAlarmNotifications(orderId);
    } catch {
      // taken by another partner, or offline: the order screen and the alarm say what happened
    }
    refresh();
    if (action === 'accept') openOrder(orderId);
  };

  const openOrder = (orderId: string | null) => {
    if (isExecutive) {
      if (orderId) router.push({ pathname: '/rider/[id]', params: { id: orderId } });
      else router.push('/rider/inbox');
    } else if (isPartner) {
      if (orderId) router.push({ pathname: '/partner/order/[id]', params: { id: orderId } });
      else router.push('/partner/inbox');
    }
  };

  const { sound } = useAlertSound();
  usePhonePush({
    ownerId,
    channelName: 'Pickups and orders',
    loudChannelName: 'New orders and pickups',
    loudSounds: ALERT_SOUNDS.map(s => ({ id: s.id, label: s.label })),
    sound,
    register: (token, platform) => pushApi.register(token, platform, 'partner', sound),
    unregister: token => pushApi.unregister(token),
    onArrive: refresh,
    onOpen: (data: PushData, action?: string) => {
      const orderId = typeof data?.orderId === 'string' ? data.orderId : null;
      if (isPartner && orderId && (action === 'accept' || action === 'pause')) void answerAlarm(orderId, action);
      else openOrder(orderId);
    },
  });

  const items = isPartner ? staffInbox.data : isExecutive ? executiveInbox.data : undefined;
  return (
    <InAppNotifier
      items={items}
      onOpen={(item: InboxItem) => {
        if (!item.isRead) {
          const mark = isExecutive ? executiveApi.markRead(item.id) : notificationsApi.markRead(item.id);
          void mark.catch(() => undefined).then(refresh);
        }
        openOrder(item.orderId);
      }}
    />
  );
}
