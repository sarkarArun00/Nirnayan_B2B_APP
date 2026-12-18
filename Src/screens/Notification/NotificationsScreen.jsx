import React, {
  useState,
  useMemo,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import {
  View,
  Text,
  Modal,
  FlatList,
  StatusBar,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import ClientService from '../../services/client_service';

const PAGE_LIMIT = 10;

/* -------------------------------------------------------------------------- */
/*  THEME                                                                     */
/* -------------------------------------------------------------------------- */
const COLORS = {
  bg: '#FFFFFF', // isRead: true
  unreadBg: '#E9FBE9', // isRead: false
  headerBg: '#E9FBE9',
  text: '#1F2937',
  textMuted: '#6B7280',
  border: '#E5E7EB',
  green: '#16A34A',
  blue: '#2563EB',
  red: '#DC2626',
  badgeBg: '#E5E7EB',
  tabActive: '#111827',
};

// Colour + short label per module. Add more modules as your backend sends them.
const MODULE_STYLES = {
  Expense: { label: 'EX', bg: '#DBEAFE', fg: '#1D4ED8' },
  Accounts: { label: 'AC', bg: '#FEF3C7', fg: '#B45309' },
  Task: { label: 'TK', bg: '#EDE9FE', fg: '#6D28D9' },
  default: { label: 'N', bg: '#E5E7EB', fg: '#4B5563' },
};

/* -------------------------------------------------------------------------- */
/*  HELPERS                                                                   */
/* -------------------------------------------------------------------------- */
// true only when isRead is false (also handles "false" / 0)
const isUnread = item =>
  item?.isRead === false || item?.isRead === 'false' || item?.isRead === 0;

const timeAgo = iso => {
  if (!iso) return '';
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo}mo`;
  return `${Math.floor(mo / 12)}y`;
};

// Makes the document number (e.g. VO/26-27/NH3/6591) bold inside the message.
const renderMessage = (message = '') => {
  const parts = message.split(/(VO\/[^\s]+)/g);
  return parts.map((part, i) =>
    /^VO\//.test(part) ? (
      <Text key={i} style={styles.bold}>
        {part}
      </Text>
    ) : (
      <Text key={i}>{part}</Text>
    ),
  );
};

// Normalises messages like "approval.Previous" -> "approval. Previous"
const cleanMessage = (m = '') => m.replace(/\.(?=[A-Z])/g, '. ');

/* -------------------------------------------------------------------------- */
/*  NOTIFICATION ROW                                                          */
/* -------------------------------------------------------------------------- */
const NotificationItem = React.memo(({ item, onPress, onMenu }) => {
  const mod = MODULE_STYLES[item.module] || MODULE_STYLES.default;
  const unread = isUnread(item);

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => onPress(item)}
      style={[
        styles.itemRow,
        { backgroundColor: unread ? COLORS.unreadBg : COLORS.bg },
      ]}
    >
      <View style={[styles.avatar, { backgroundColor: mod.bg }]}>
        <Text style={[styles.avatarText, { color: mod.fg }]}>{mod.label}</Text>
      </View>

      <View style={styles.itemContent}>
        <Text style={styles.message}>
          {renderMessage(cleanMessage(item.message))}
        </Text>
        {!!item.module && (
          <View style={styles.moduleChip}>
            <Text style={styles.moduleChipText}>{item.module}</Text>
          </View>
        )}
      </View>

      <View style={styles.timeMenuWrap}>
        <Text style={styles.time}>{timeAgo(item.createdAt)}</Text>
        <TouchableOpacity
          onPress={() => onMenu(item)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.menuDots}>•••</Text>
        </TouchableOpacity>
        {unread && <View style={styles.unreadDot} />}
      </View>
    </TouchableOpacity>
  );
});

/* -------------------------------------------------------------------------- */
/*  TABS                                                                      */
/* -------------------------------------------------------------------------- */
const Tabs = ({ active, counts, onChange }) => {
  const tabs = [
    { key: 'all', label: 'All' },
    { key: 'mentions', label: 'Mentions' },
    { key: 'unread', label: 'Unread' },
  ];
  return (
    <View style={styles.tabsWrap}>
      {tabs.map(t => {
        const isActive = active === t.key;
        return (
          <TouchableOpacity
            key={t.key}
            style={[styles.tab, isActive && styles.tabActive]}
            onPress={() => onChange(t.key)}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>
              {t.label}
            </Text>
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>{counts[t.key]}</Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

/* -------------------------------------------------------------------------- */
/*  NOTIFICATIONS SCREEN                                                      */
/*  Works as a Stack.Screen (uses navigation.goBack) AND inside <Modal>       */
/*  (uses the onBack prop).                                                   */
/*  Only API used: ClientService.getGeneralNotifications(page, limit)         */
/*                                                                            */
/*  Background colour comes from isRead:                                      */
/*    isRead: false -> green    isRead: true -> white                         */
/*  Tapping a message sets that item's isRead to true, and it stays true      */
/*  after pull-to-refresh / loading the next page.                            */
/* -------------------------------------------------------------------------- */
export const NotificationsScreen = ({ onBack, onNotificationPress }) => {
  const navigation = useNavigation();

  const [activeTab, setActiveTab] = useState('all');
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true); // first load
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const fetchingRef = useRef(false);

  // ids the user tapped: these are forced to isRead: true even if the server
  // still returns false on the next refresh / page load
  const readIdsRef = useRef(new Set());

  /* ----- back handling ----- */
  const handleBack = useCallback(() => {
    if (onBack) {
      onBack(); // used inside the <Modal> wrapper
    } else if (navigation?.canGoBack?.()) {
      navigation.goBack(); // used as a Stack.Screen
    } else {
      navigation?.navigate?.('Home'); // fallback: change to your first screen name
    }
  }, [onBack, navigation]);

  /* ----- fetch page ----- */
  const fetchPage = useCallback(async (page, mode) => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;

    if (mode === 'initial') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    if (mode === 'more') setLoadingMore(true);
    setError(null);

    try {
      // Service returns the FULL body: { status, success, data: [...], pagination }
      const body = await ClientService.getGeneralNotifications(
        page,
        PAGE_LIMIT,
      );

      const rawItems = Array.isArray(body)
        ? body
        : Array.isArray(body?.data)
        ? body.data
        : [];

      // items the user already tapped stay isRead: true
      const newItems = rawItems.map(n =>
        readIdsRef.current.has(n.id) ? { ...n, isRead: true } : n,
      );

      const pg = body?.pagination ?? {
        total: newItems.length,
        page,
        limit: PAGE_LIMIT,
        totalPages: 1,
      };

      setPagination(pg);
      setItems(prev => {
        if (mode === 'more') {
          const seen = new Set(prev.map(i => i.id));
          return [...prev, ...newItems.filter(i => !seen.has(i.id))];
        }
        return newItems;
      });
    } catch (e) {
      setError(
        e?.response?.data?.message ||
          'Unable to load notifications. Please try again.',
      );
    } finally {
      fetchingRef.current = false;
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    fetchPage(1, 'initial');
  }, [fetchPage]);

  const handleRefresh = () => fetchPage(1, 'refresh');

  const handleLoadMore = () => {
    if (loading || refreshing || loadingMore) return;
    if (pagination.page >= pagination.totalPages) return;
    fetchPage(pagination.page + 1, 'more');
  };

  /* ----- actions ----- */
  // Tap a message -> that item becomes isRead: true (background turns white)
  const handlePress = useCallback(
    item => {
      readIdsRef.current.add(item.id);
      setItems(prev =>
        prev.map(i => (i.id === item.id ? { ...i, isRead: true } : i)),
      );
      onNotificationPress?.(item); // navigate using item.pageLink / item.pageId / item.referenceId
    },
    [onNotificationPress],
  );

  const handleMenu = useCallback(item => {
    // TODO: open an action sheet if you need one
    console.log('Menu pressed for', item.id);
  }, []);

  /* ----- tabs ----- */
  const counts = useMemo(
    () => ({
      all: pagination.total || items.length,
      mentions: items.filter(i => i.notificationType === 'mention').length,
      unread: items.filter(isUnread).length, // unread among loaded items
    }),
    [items, pagination.total],
  );

  const filtered = useMemo(() => {
    if (activeTab === 'mentions') {
      return items.filter(i => i.notificationType === 'mention');
    }
    if (activeTab === 'unread') {
      return items.filter(isUnread);
    }
    return items;
  }, [items, activeTab]);

  /* ----- render ----- */
  const renderEmpty = () => {
    if (loading) {
      return (
        <View style={styles.empty}>
          <ActivityIndicator size="large" color={COLORS.green} />
        </View>
      );
    }
    if (error) {
      return (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Something went wrong</Text>
          <Text style={styles.emptyText}>{error}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => fetchPage(1, 'initial')}
          >
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>You're all caught up</Text>
        <Text style={styles.emptyText}>
          New notifications will show up here.
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.headerBg} />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.7}
          accessibilityLabel="Go back"
        >
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notifications</Text>
      </View>

      <Tabs active={activeTab} counts={counts} onChange={setActiveTab} />

      <FlatList
        data={filtered}
        keyExtractor={item => String(item.id)}
        renderItem={({ item }) => (
          <NotificationItem
            item={item}
            onPress={handlePress}
            onMenu={handleMenu}
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator
              style={{ marginVertical: 16 }}
              color={COLORS.green}
            />
          ) : null
        }
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.green}
            colors={[COLORS.green]}
          />
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
      />
    </SafeAreaView>
  );
};

/* -------------------------------------------------------------------------- */
/*  OPTIONAL <Modal> WRAPPER (default export)                                 */
/*  Only needed if you open it with a `visible` state instead of navigation.  */
/* -------------------------------------------------------------------------- */
export default function NotificationsModal({
  visible,
  onClose,
  onNotificationPress,
}) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'fullScreen' : undefined}
      onRequestClose={onClose} // Android hardware back button
      statusBarTranslucent
    >
      <NotificationsScreen
        onBack={onClose}
        onNotificationPress={onNotificationPress}
      />
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/*  USAGE (as a navigator screen — TabNavigator.jsx)                          */
/* -------------------------------------------------------------------------- */
/*
import { NotificationsScreen } from '../screens/Notifications/NotificationsModal';

<Stack.Screen
  name="NotificationsModal"
  component={NotificationsScreen}
  options={{ headerShown: false, presentation: 'modal' }}
/>

// open from the bell icon:
navigation.navigate('NotificationsModal');
*/

/* -------------------------------------------------------------------------- */
/*  STYLES                                                                    */
/* -------------------------------------------------------------------------- */
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.headerBg,
    paddingHorizontal: 12,
    paddingTop:
      Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 8 : 12,
    paddingBottom: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  backArrow: { fontSize: 24, color: COLORS.text },
  headerTitle: { fontSize: 17, fontWeight: '600', color: COLORS.text },

  tabsWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.headerBg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: COLORS.tabActive },
  tabLabel: { fontSize: 14, color: COLORS.textMuted, fontWeight: '500' },
  tabLabelActive: { color: COLORS.tabActive, fontWeight: '700' },
  tabBadge: {
    marginLeft: 6,
    minWidth: 20,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
    backgroundColor: COLORS.badgeBg,
    alignItems: 'center',
  },
  tabBadgeText: { fontSize: 11, color: COLORS.text, fontWeight: '600' },

  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  itemContent: { flex: 1, marginHorizontal: 12 },
  separator: { height: 1, backgroundColor: COLORS.border },

  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 13, fontWeight: '700' },

  message: { fontSize: 13.5, lineHeight: 19, color: COLORS.textMuted },
  bold: { fontWeight: '700', color: COLORS.text },

  moduleChip: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: COLORS.badgeBg,
  },
  moduleChipText: { fontSize: 11, fontWeight: '600', color: COLORS.textMuted },

  timeMenuWrap: { alignItems: 'flex-end', minWidth: 32 },
  time: { fontSize: 12, color: COLORS.textMuted },
  menuDots: {
    marginTop: 6,
    fontSize: 12,
    letterSpacing: 1,
    color: COLORS.text,
    fontWeight: '700',
  },
  unreadDot: {
    marginTop: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.green,
  },

  empty: { alignItems: 'center', paddingVertical: 64, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  emptyText: {
    marginTop: 4,
    fontSize: 13.5,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 16,
    backgroundColor: COLORS.blue,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 6,
  },
  retryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
});