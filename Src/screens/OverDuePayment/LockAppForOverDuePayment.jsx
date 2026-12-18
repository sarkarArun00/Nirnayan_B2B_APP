import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  BackHandler,
  Image,
  Modal,
} from 'react-native';

import { useFocusEffect } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { GlobalStyles } from '../../GlobalStyles';
import ClientService from '../../services/client_service';
import { getSession } from '../../utils/session';

const HOME_ROUTE = 'AppTabs';

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const formatDue = iso => {
  if (!iso) return '';

  const d = new Date(iso);

  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
};

const money = n => {
  const v = Number(n) || 0;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};

export default function LockAppForOverDuePayment({ navigation }) {
  const [ids, setIds] = useState({
    clientId: null,
    centreId: null,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [overdue, setOverdue] = useState([]);
  // 2-hour payment countdown
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [receiptCreatedAt, setReceiptCreatedAt] = useState(null);

  // Read the receipt creation date saved after a successful payment.
  const getReceiptCreatedAt = async () => {
    try {
      const savedDate = await AsyncStorage.getItem('receiptCreatedAt');

      console.log('Receipt Created At:', savedDate);

      setReceiptCreatedAt(savedDate);
    } catch (error) {
      console.log('Error retrieving receipt date:', error);
      setReceiptCreatedAt(null);
    }
  };

  // Load the saved receipt date when this screen mounts.
  useEffect(() => {
    getReceiptCreatedAt();
  }, []);

  // Logout modal state
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  // ---------- 2 Hour Countdown Timer ----------
  useEffect(() => {
    let interval;

    if (!receiptCreatedAt) {
      setRemainingSeconds(null);
      return undefined;
    }

    const createdTime = new Date(receiptCreatedAt).getTime();

    if (Number.isNaN(createdTime)) {
      setRemainingSeconds(null);
      return undefined;
    }

    // Expiry time = API createdAt + 2 hours
    const expiryTime = createdTime + 2 * 60 * 60 * 1000;

    const updateTimer = () => {
      const remaining = Math.max(
        0,
        Math.ceil((expiryTime - Date.now()) / 1000),
      );

      setRemainingSeconds(remaining);

      if (remaining <= 0 && interval) {
        clearInterval(interval);
      }
    };

    updateTimer();
    interval = setInterval(updateTimer, 1000);

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [receiptCreatedAt]);

  const formatCountdown = seconds => {
    if (seconds === null) return '--:--:--';

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    return [
      String(hours).padStart(2, '0'),
      String(minutes).padStart(2, '0'),
      String(secs).padStart(2, '0'),
    ].join(':');
  };
  // Block Android hardware back button
  useEffect(() => {
    navigation.setOptions?.({
      gestureEnabled: false,
      headerBackVisible: false,
    });

    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);

    return () => sub.remove();
  }, [navigation]);

  // Check overdue invoices
  const check = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const session = await getSession();
      const user = session?.userData;

      const clientId = user?.clientId ?? user?.client_id ?? user?.id ?? null;

      const centreId =
        session?.centreId ?? user?.centreId ?? user?.centre_id ?? null;

      setIds({ clientId, centreId });

      if (!clientId) {
        setError('Client details not found. Please log in again.');
        return;
      }

      const res = await ClientService.getOverdueInvoices(clientId);

      const list = Array.isArray(res?.data) ? res.data : [];

      if (res?.success && list.length === 0) {
        navigation.reset({
          index: 0,
          routes: [{ name: HOME_ROUTE }],
        });

        return;
      }

      setOverdue(list);
    } catch (e) {
      console.log('Overdue check error:', e);

      setError('Could not check your payment status. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [navigation]);

  // Recheck whenever screen gets focus
  useFocusEffect(
    useCallback(() => {
      check();
    }, [check]),
  );

  // Logout function
  const handleLogout = async () => {
    try {
      setLogoutLoading(true);

      await AsyncStorage.multiRemove([
        'token',
        'user_id',
        'user_name',
        'user_email',
        'lastLogin',
        
      ]);

      setShowLogoutModal(false);

      navigation.reset({
        index: 0,
        routes: [{ name: 'Login' }],
      });
    } catch (error) {
      console.log('Logout error:', error);
    } finally {
      setLogoutLoading(false);
    }
  };

  // Navigate to payment screen
  const goToPay = () => {
    navigation.navigate('OverDuePayment', {
      clientId: ids.clientId,
      centreId: ids.centreId,
      fromLock: true,
    });
  };

  const totalDue = overdue.reduce(
    (sum, inv) => sum + (Number(inv.due_amount) || 0),
    0,
  );

  // Loading screen
  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#20B167" />

        <Text style={styles.loadingText}>Checking payment status...</Text>
      </SafeAreaView>
    );
  }

  // Error screen
  if (error) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.msg}>{error}</Text>

        <TouchableOpacity
          style={[GlobalStyles.applyBtnFullWidth, { marginTop: 20 }]}
          onPress={check}
        >
          <Text style={GlobalStyles.applyBtnTextNew}>Retry</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.errorLogoutButton}
          onPress={() => setShowLogoutModal(true)}
        >
          <Image
            source={require('../../../assets/logout2.png')}
            style={styles.menuImg}
          />

          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>

        <LogoutModal
          visible={showLogoutModal}
          onCancel={() => setShowLogoutModal(false)}
          onConfirm={handleLogout}
          loading={logoutLoading}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Top Gradient Section */}
      <LinearGradient
        colors={['#fde3df', 'transparent']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.top}
      >
        <View style={styles.lockCircle}>
          <Icon name="lock-closed" size={34} color="#EF6755" />
        </View>
        <View style={styles.header}>
          {/* 2 Hour Countdown */}
          <View style={styles.timerContainer}>
            <Icon name="time-outline" size={19} color="#EF6755" />

            <View>
              <Text style={styles.timerLabel}>Account Update In</Text>

              <Text style={styles.timerValue}>
                {remainingSeconds === null
                  ? '--:--:--'
                  : formatCountdown(remainingSeconds)}
              </Text>
            </View>
          </View>

          {/* Logout Button */}
          <TouchableOpacity
            style={styles.logoutButton}
            onPress={() => setShowLogoutModal(true)}
            activeOpacity={0.7}
          >
            <Image
              source={require('../../../assets/logout2.png')}
              style={styles.menuImg}
            />

            <Text style={styles.logoutText}>Log Out</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.title}>Pending invoices require attention</Text>

        <Text style={styles.sub}>
          Access to your account is temporarily restricted because the following
          invoices are overdue. Please contact the accounts department to
          resolve the outstanding invoices.
        </Text>

        {/* Total Overdue */}
        {/*
        <View style={styles.totalBox}>
          <Text style={styles.totalLabel}>Total Overdue</Text>
          <Text style={styles.totalValue}>
            ₹ {money(totalDue)}
          </Text>
        </View>
        */}
      </LinearGradient>

      {/* Invoice List */}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {overdue.map((inv, index) => (
          <View key={inv.id ?? index} style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.invDate}>Invoice</Text>

              <Text style={styles.invId}>{inv.invoice_id}</Text>

              <Text style={styles.invDate}>
                Due on {formatDue(inv.due_date)}
              </Text>
            </View>

            {/* Invoice Amount */}
            {/*
            <Text style={styles.invAmt}>
              ₹ {money(inv.due_amount)}
            </Text>
            */}
          </View>
        ))}
      </ScrollView>

      {/* Pay Now Footer */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={GlobalStyles.applyBtnFullWidth}
          onPress={goToPay}
          activeOpacity={0.8}
        >
          <Text style={GlobalStyles.applyBtnTextNew}>Pay Now</Text>
        </TouchableOpacity>
      </View>

      {/* Logout Confirmation Modal */}
      <LogoutModal
        visible={showLogoutModal}
        onCancel={() => setShowLogoutModal(false)}
        onConfirm={handleLogout}
        loading={logoutLoading}
      />
    </SafeAreaView>
  );
}

// Logout Confirmation Modal
const LogoutModal = ({ visible, onCancel, onConfirm, loading }) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalBox}>
          <View style={styles.modalIcon}>
            <Icon name="log-out-outline" size={30} color="#EF6755" />
          </View>

          <Text style={styles.modalTitle}>Logout</Text>

          <Text style={styles.modalMessage}>
            Are you sure you want to log out of your account?
          </Text>

          <View style={styles.modalActions}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={onCancel}
              disabled={loading}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.confirmButton}
              onPress={onConfirm}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <Text style={styles.confirmText}>Logout</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF',
  },

  center: {
    flex: 1,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  loadingText: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    color: '#8F8F8F',
    marginTop: 12,
  },

  msg: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    color: '#8F8F8F',
    textAlign: 'center',
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFF1EF',
  },

  headerTitle: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 15,
    color: '#222',
  },

  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF1EF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },

  errorLogoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF1EF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 20,
  },

  menuImg: {
    width: 17,
    height: 17,
    resizeMode: 'contain',
    marginRight: 6,
  },

  logoutText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: '#EF6755',
  },

  top: {
    alignItems: 'center',
    paddingTop: 30,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },

  lockCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(239,103,85,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    marginTop: 15,
  },

  title: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 20,
    color: '#000',
    textAlign: 'center',
  },

  sub: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    lineHeight: 19,
    color: '#8F8F8F',
    textAlign: 'center',
    marginTop: 6,
  },

  totalBox: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(239,103,85,0.15)',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },

  totalLabel: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    color: '#EF6755',
  },

  totalValue: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 20,
    color: '#EF6755',
  },

  scrollContent: {
    padding: 16,
    paddingBottom: 20,
  },

  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderRadius: 15,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#8D8D8D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.17,
    shadowRadius: 16,
    elevation: 6,
  },

  invId: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    color: '#948D7A',
  },

  invDate: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    color: '#9F9F9F',
  },

  invAmt: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    color: '#EF6755',
  },

  footer: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#EEE',
  },

  // Logout Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  modalBox: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },

  modalIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FFF1EF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },

  modalTitle: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 19,
    color: '#222',
  },

  modalMessage: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    color: '#888',
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 20,
  },

  modalActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    width: '100%',
    marginTop: 24,
    gap: 12,
  },

  cancelButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 9,
    backgroundColor: '#F1F1F1',
    alignItems: 'center',
  },

  cancelText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 13,
    color: '#555',
  },

  confirmButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 9,
    backgroundColor: '#EF6755',
    alignItems: 'center',
    justifyContent: 'center',
  },

  confirmText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 13,
    color: '#FFF',
  },
  timerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF1EF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },

  timerLabel: {
    fontFamily: 'Poppins-Regular',
    fontSize: 9,
    color: '#888',
  },

  timerValue: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 15,
    color: '#EF6755',
    letterSpacing: 1,
  },
});
