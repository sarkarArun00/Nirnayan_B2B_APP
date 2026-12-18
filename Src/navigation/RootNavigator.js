// Src/navigation/RootNavigator.js
import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import SliderScreens from '../screens/sliderScreens/sliderScreens';
import Login from '../screens/Login/Login';
import TabNavigator from './TabNavigator';
// <-- adjust these two paths to where the files actually live
import LockAppForOverDuePayment from '../screens/OverDuePayment/LockAppForOverDuePayment';
import OverDuePayment from '../screens/OverDuePayment/OverDuePayment';

const Stack = createNativeStackNavigator();

export default function RootNavigator() {
  const [initialRoute, setInitialRoute] = useState(null);

  useEffect(() => {
    const checkState = async () => {
      const hasSeen = await AsyncStorage.getItem('hasSeenOnboarding');
      const token = await AsyncStorage.getItem('token');

      if (!hasSeen) {
        setInitialRoute('Onboarding');
      } else if (!token) {
        setInitialRoute('Login');
      } else {
        // Logged-in users also go through the overdue check
        setInitialRoute('LockAppForOverDuePayment');
      }
    };

    checkState();
  }, []);

  if (!initialRoute) return null; // can return a loader

  return (
    <Stack.Navigator
      initialRouteName={initialRoute}
      screenOptions={{ headerShown: false }}
    >
      <Stack.Screen name="Onboarding" component={SliderScreens} />
      <Stack.Screen name="Login" component={Login} />

      <Stack.Screen
        name="LockAppForOverDuePayment"
        component={LockAppForOverDuePayment}
        options={{ gestureEnabled: false }}
      />
      <Stack.Screen name="OverDuePayment" component={OverDuePayment} />

      <Stack.Screen name="AppTabs" component={TabNavigator} />
    </Stack.Navigator>
  );
}