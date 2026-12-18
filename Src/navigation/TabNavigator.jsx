import React, { useState, useEffect } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

// Screens
import HomeScreen from '../screens/HomeScreen';
import ProfileScreen from '../screens/Profile';
import SettingsScreen from '../screens/SettingsScreen';
import Registration from '../screens/Registration/Registration';
import Inventory from '../screens/Inventory/Inventory';
import Reports from '../screens/Reports/Reports';
import Accounts from '../screens/Accounts/Accounts';
import SliderScreens from '../screens/sliderScreens/sliderScreens'; // ✅ Capitalized for component
import Login from '../screens/Login/Login';
import ResetPassword from '../screens/ResetPassword/ResetPassword';
import Partner from '../screens/Partners/Partner/Partner';
import ViewAllRates from '../screens/Partners/PartnerAndTemplates/PartnerRate_TemplateRate';
import PartnerRate from '../screens/Partners/PartnerRate/PartnerRatePercentPage';
import PartnerRateAmountPage from '../screens/Partners/PartnerRate/PartnerRateAmountPage';
import PatientReceipts from '../screens/PatientReceipts/PatientReceipts';
import DownloadRates from '../screens/Partners/DownloadRates/DownloadRates';
import ServiceEstimate from '../screens/ServiceEstimate/ServiceEstimate';
import NewEstimate from '../screens/ServiceEstimate/NewEstimate';
import ServiceInvestigations from '../screens/ServiceEstimate/ServiceInvestigations';
import ProfilePage from '../screens/Profile/ProfilePage';
import LocationPage from '../screens/Profile/LocationPage';
import ListProduct from '../screens/Registration/ListProduct';
import RequestSample from '../screens/SamplePickup/RequestSample';
import TrackingSample from '../screens/TrackingSample/TrackingSample';
import TrackingInvestigation from '../screens/TrackingSample/TrackingInvestigation';
import TrackingMap from '../screens/TrackingSample/TrackingMap';
import CreateTicket from '../screens/Ticket/CreateTicket';
import TicketDashboard from '../screens/Ticket/TicketDashboard';
import TicketDetails from '../screens/Ticket/TicketDetails';
import CreateDocuments from '../screens/MyDocuments/CreateDocuments';
import ReportList from '../screens/Reports/ReportList';
import PatientRecive from '../screens/Accounts/PatientRecive';
import BusinessOverview from '../screens/Accounts/BusinessOverview';
import PartnerReceipts from '../screens/Accounts/PartnerReceipts';
import PartnerLedgerView from '../screens/Accounts/PartnerLedgerView';
import BusinessOverViewSearch from '../screens/Accounts/BusinessOverViewSearch';
import PaymentSuccess from '../screens/Accounts/PaymentSuccess';
import clientLedgerView from '../screens/Accounts/clientLedgerView';
import InvoiceManagement from '../screens/Accounts/InvoiceManagement';
import MakePayment from '../screens/Accounts/MakePayment';
import BusinessReports from '../screens/Accounts/BusinessReports';
import BusinessReportsDetails from '../screens/Accounts/BusinessReportsDetails';
import PaymentHistory from '../screens/Accounts/PaymentHistory';
import RazorpayPayment from '../screens/RazorpayPayment/RazorpayPayment';
import NotificationsScreen from '../screens/Notification/NotificationsScreen';
import LockAppForOverDuePayment from '../screens/OverDuePayment/LockAppForOverDuePayment';
import OverDuePayment from '../screens/OverDuePayment/OverDuePayment';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const CustomTabBar = props => {
  const { state, descriptors, navigation } = props;
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.tabBarContainer, { paddingBottom: insets.bottom }]}>
      <View style={styles.tabBarContent}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = options.tabBarLabel || route.name;
          const isFocused = state.index === index;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
            });

            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          let iconName;
          switch (route.name) {
            case 'Home':
              iconName = isFocused ? 'home' : 'home-outline';
              break;
            case 'Registration':
              iconName = isFocused ? 'search' : 'search-outline';
              break;
            case 'Inventory':
              iconName = isFocused ? 'cube' : 'cube-outline';
              break;
            case 'Reports':
              iconName = isFocused ? 'document-text' : 'document-text-outline';
              break;
            case 'Accounts':
              iconName = isFocused ? 'wallet' : 'wallet-outline';
              break;
            default:
              iconName = 'ellipse-outline';
          }

          return (
            <View key={index} style={styles.tabItem}>
              <TouchableOpacity
                style={styles.tabButton}
                onPress={onPress}
                activeOpacity={0.7}
              >
                <Icon
                  name={iconName}
                  size={24}
                  color={isFocused ? '#00AA5B' : '#757575'}
                />
                <Text
                  style={[
                    styles.tabLabel,
                    { color: isFocused ? '#00AA5B' : '#757575' },
                  ]}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </View>
    </View>
  );
};

const TabNavigator = () => (
  <Tab.Navigator
    tabBar={props => <CustomTabBar {...props} />}
    screenOptions={{ headerShown: false }}
  >
    <Tab.Screen
      name="Home"
      component={HomeScreen}
      options={{ tabBarLabel: 'Home' }}
    />
    <Tab.Screen
      name="Registration"
      component={Registration}
      options={{ tabBarLabel: 'Registration' }}
    />
    <Tab.Screen
      name="Inventory"
      component={Inventory}
      options={{ tabBarLabel: 'Inventory' }}
    />
    <Tab.Screen
      name="Reports"
      component={Reports}
      options={{ tabBarLabel: 'Reports' }}
    />
    <Tab.Screen
      name="Accounts"
      component={Accounts}
      options={{ tabBarLabel: 'Accounts' }}
    />
  </Tab.Navigator>
);

const AppNavigator = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Main" component={TabNavigator} />
      <Stack.Screen name="SliderScreens" component={SliderScreens} />
      <Stack.Screen name="Login" component={Login} />
      <Stack.Screen name="Registration" component={Registration} />
      <Stack.Screen name="Reports" component={Reports} />
      <Stack.Screen name="ResetPassword" component={ResetPassword} />
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="Partner" component={Partner} />
      <Stack.Screen name="ViewAllRates" component={ViewAllRates} />
      <Stack.Screen name="PartnerRate" component={PartnerRate} />
      <Stack.Screen
        name="PartnerRateAmountPage"
        component={PartnerRateAmountPage}
      />
      <Stack.Screen
        name="LockAppForOverDuePayment"
        component={LockAppForOverDuePayment}
        options={{ gestureEnabled: false }}
      />
      <Stack.Screen name="OverDuePayment" component={OverDuePayment} />
      <Stack.Screen name="PatientReceipts" component={PatientReceipts} />
      <Stack.Screen name="DownloadRates" component={DownloadRates} />
      <Stack.Screen name="ServiceEstimate" component={ServiceEstimate} />
      <Stack.Screen name="NewEstimate" component={NewEstimate} />
      <Stack.Screen
        name="ServiceInvestigations"
        component={ServiceInvestigations}
      />

      <Stack.Screen name="ProfilePage" component={ProfilePage} />
      <Stack.Screen name="LocationPage" component={LocationPage} />
      <Stack.Screen name="ListProduct" component={ListProduct} />
      <Stack.Screen name="RequestSample" component={RequestSample} />
      <Stack.Screen name="TrackingSample" component={TrackingSample} />
      <Stack.Screen
        name="TrackingInvestigation"
        component={TrackingInvestigation}
      />
      <Stack.Screen
        name="NotificationsModal"
        component={NotificationsScreen}
        options={{
          headerShown: false,
          presentation: 'modal', // slides up like a modal
          animation: 'slide_from_bottom',
        }}
      />

      <Stack.Screen name="AppTabs" component={TabNavigator} />
      <Stack.Screen name="TrackingMap" component={TrackingMap} />
      <Stack.Screen name="Accounts" component={Accounts} />
      <Stack.Screen name="CreateTicket" component={CreateTicket} />
      <Stack.Screen name="TicketDashboard" component={TicketDashboard} />
      <Stack.Screen name="TicketDetails" component={TicketDetails} />
      <Stack.Screen name="CreateDocuments" component={CreateDocuments} />
      <Stack.Screen name="ReportList" component={ReportList} />
      <Stack.Screen name="PatientRecive" component={PatientRecive} />
      <Stack.Screen name="BusinessOverview" component={BusinessOverview} />
      <Stack.Screen name="PartnerReceipts" component={PartnerReceipts} />
      <Stack.Screen name="PartnerLedgerView" component={PartnerLedgerView} />
      <Stack.Screen
        name="BusinessOverViewSearch"
        component={BusinessOverViewSearch}
      />
      <Stack.Screen name="PaymentSuccess" component={PaymentSuccess} />
      <Stack.Screen name="clientLedgerView" component={clientLedgerView} />
      <Stack.Screen name="InvoiceManagement" component={InvoiceManagement} />
      <Stack.Screen name="MakePayment" component={MakePayment} />
      <Stack.Screen name="BusinessReports" component={BusinessReports} />
      <Stack.Screen
        name="BusinessReportsDetails"
        component={BusinessReportsDetails}
      />
      <Stack.Screen name="PaymentHistory" component={PaymentHistory} />
      <Stack.Screen
        name="RazorpayPayment"
        component={RazorpayPayment}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
};

export default AppNavigator;

const styles = StyleSheet.create({
  tabBarContainer: {
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
  },
  tabBarContent: {
    flexDirection: 'row',
    height: 65,
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 5,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
  },
  tabButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 0,
    paddingHorizontal: 0,
    borderRadius: 12,
    minHeight: 50,
    minWidth: 55,
  },
  tabLabel: {
    fontFamily: 'Poppins-Regular',
    fontSize: 10,
    fontWeight: '500',
    marginTop: 4,
    textAlign: 'center',
  },
});
