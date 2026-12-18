import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ImageBackground,
    Image,
    ScrollView,
    KeyboardAvoidingView,
    Platform,
    Modal,
    BackHandler,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import AuthService from '../../services/auth_service';
import AlertModal from '../../components/AlertModal'; // <-- adjust path to where AlertModal.js lives

function Login() {
    const navigation = useNavigation();

    // Login form
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [emailOrMobile, setEmailOrMobile] = useState('');
    const [password, setPassword] = useState('');
    const [loginLoading, setLoginLoading] = useState(false);
    const [isEmailFocused, setIsEmailFocused] = useState(false);
    const [isPasswordFocused, setIsPasswordFocused] = useState(false);
    const [errors, setErrors] = useState({
        emailOrMobile: '',
        password: '',
    });

    // Forgot password modal
    const [forgotModalVisible, setForgotModalVisible] = useState(false);
    const [mobileNumber, setMobileNumber] = useState('');

    // Reset password modal
    const [resetPasswordModal, setResetPasswordModal] = useState(false);
    const [focusedInput, setFocusedInput] = useState(null);
    const [oldPassword, setOldPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');

    // Alert modal state
    const [alertState, setAlertState] = useState({
        visible: false,
        type: 'success',
        message: '',
    });
    const pendingNavigationRef = useRef(false);
    const navTimerRef = useRef(null);

    const showAlert = (type, message) => {
        setAlertState({ visible: true, type, message });
    };

    const closeAlert = () => {
        if (navTimerRef.current) {
            clearTimeout(navTimerRef.current);
            navTimerRef.current = null;
        }

        setAlertState(prev => ({ ...prev, visible: false }));

        // After a successful login, go to the app when the alert closes
        if (pendingNavigationRef.current) {
            pendingNavigationRef.current = false;
            // navigation.replace('AppTabs');
            navigation.replace('LockAppForOverDuePayment');
        }
    };

    // Block hardware back button on login screen
    useEffect(() => {
        const backAction = () => true;
        const backHandler = BackHandler.addEventListener(
            'hardwareBackPress',
            backAction,
        );
        return () => backHandler.remove();
    }, []);

    // Clear timer on unmount
    useEffect(() => {
        return () => {
            if (navTimerRef.current) {
                clearTimeout(navTimerRef.current);
            }
        };
    }, []);

    const validateEmail = value => {
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailPattern.test(value);
    };

    const validateMobile = value => {
        const cleanedValue = value.replace(/[\s()+-]/g, '');

        // Accepts:
        // 4563214569
        // 914563214569
        // +914563214569
        return /^(?:91)?\d{10}$/.test(cleanedValue);
    };

    const normalizeEmailOrMobile = value => {
        const trimmedValue = value.trim();

        if (validateEmail(trimmedValue)) {
            return trimmedValue.toLowerCase();
        }

        const cleanedMobile = trimmedValue.replace(/[\s()+-]/g, '');

        // Remove 91 only when the number contains 12 digits.
        if (cleanedMobile.length === 12 && cleanedMobile.startsWith('91')) {
            return cleanedMobile.substring(2);
        }

        return cleanedMobile;
    };

    const formatLoginDate = () => {
        const months = [
            'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
            'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
        ];
        const now = new Date();

        const day = now.getDate();
        const month = months[now.getMonth()];
        const year = now.getFullYear();

        let hours = now.getHours();
        const minutes = now.getMinutes().toString().padStart(2, '0');
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;

        return `${day} ${month} ${year}, at ${hours}:${minutes} ${ampm}`;
    };

    const handleLogin = async () => {
        const identifier = emailOrMobile.trim();

        const newErrors = {
            emailOrMobile: '',
            password: '',
        };

        let isValid = true;

        if (!identifier) {
            newErrors.emailOrMobile =
                'Email address or mobile number is required';
            isValid = false;
        } else if (!validateEmail(identifier) && !validateMobile(identifier)) {
            newErrors.emailOrMobile =
                'Enter a valid email address or 10-digit mobile number';
            isValid = false;
        }

        if (!password) {
            newErrors.password = 'Password is required';
            isValid = false;
        } else if (password.length < 6) {
            newErrors.password = 'Password must be at least 6 characters';
            isValid = false;
        }

        setErrors(newErrors);

        if (!isValid || loginLoading) {
            return;
        }

        try {
            setLoginLoading(true);

            const loginRequest = {
                emailOrMobile: normalizeEmailOrMobile(identifier),
                user_pass: password,
            };

            const response = await AuthService.empLogin(loginRequest);

            console.log('Login API Response:', response);

            if (!response?.access_token) {
                showAlert(
                    'error',
                    response?.message ||
                        'Invalid email/mobile number or password.',
                );
                return;
            }

            // Remove password hash before saving
            const { user_pass, ...safeUserData } = response.userData || {};

            await AsyncStorage.setItem(
                'loginResponse',
                JSON.stringify({ ...response, userData: safeUserData }),
            );
            await AsyncStorage.setItem('token', response.access_token);
            await AsyncStorage.setItem(
                'centreId',
                String(response.centreId ?? ''),
            );
            await AsyncStorage.setItem('loginType', response.loginType || '');
            await AsyncStorage.setItem('success', String(response.success));
            await AsyncStorage.setItem('loginMessage', response.data || '');
            await AsyncStorage.setItem(
                'PASSWORD_EXPIRED_IN',
                String(response.passwordExpiresInDays ?? ''),
            );
            await AsyncStorage.setItem(
                'userData',
                JSON.stringify(safeUserData),
            );
            await AsyncStorage.setItem(
                'user_id',
                String(safeUserData.id ?? ''),
            );
            await AsyncStorage.setItem(
                'user_name',
                safeUserData.client_name || '',
            );
            await AsyncStorage.setItem(
                'user_email',
                safeUserData.email || '',
            );
            await AsyncStorage.setItem('lastLogin', formatLoginDate());

            // Show success alert, then navigate (on OK press or after 1 second)
            pendingNavigationRef.current = true;
            showAlert('success', 'Login Successful!');

            navTimerRef.current = setTimeout(() => {
                closeAlert();
            }, 1000);
        } catch (error) {
            console.error('Login Error:', {
                status: error?.response?.status,
                response: error?.response?.data,
                code: error?.code,
                message: error?.message,
            });

            let errorMessage =
                'Unable to connect to the server. Please check your internet connection and try again.';

            if (error?.response?.data?.message) {
                errorMessage = error.response.data.message;
            } else if (
                error?.code === 'ECONNABORTED' ||
                error?.message?.toLowerCase().includes('timeout')
            ) {
                errorMessage =
                    'The server is taking too long to respond. Please try again.';
            } else if (
                error?.message === 'Network Error' ||
                error?.code === 'ERR_NETWORK'
            ) {
                errorMessage =
                    'Network connection failed. Please check your internet connection and try again.';
            }

            showAlert('error', errorMessage);
        } finally {
            setLoginLoading(false);
        }
    };

    const handleForgotContinue = () => {
        const mobile = mobileNumber.trim();

        if (!mobile) {
            showAlert('warning', 'Please enter your mobile number.');
            return;
        }

        if (!validateMobile(mobile)) {
            showAlert('error', 'Enter a valid 10-digit mobile number.');
            return;
        }

        // TODO: call your "send OTP" API here, then show success/error alert
        // e.g. showAlert('success', 'OTP sent to your mobile number.');
    };

    const handleResetSave = () => {
        if (!oldPassword || !newPassword) {
            showAlert('warning', 'Please fill in both password fields.');
            return;
        }

        if (newPassword.length < 6) {
            showAlert('error', 'New password must be at least 6 characters.');
            return;
        }

        if (oldPassword === newPassword) {
            showAlert(
                'warning',
                'New password must be different from the old password.',
            );
            return;
        }

        // TODO: call your "reset password" API here, then show success/error alert
        // e.g. showAlert('success', 'Password updated successfully.');
    };

    return (
        <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <ImageBackground
                source={require('../../../assets/loginbg.jpg')}
                style={styles.background}
                resizeMode="cover"
            >
                <ScrollView
                    contentContainerStyle={{ flexGrow: 1 }}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={styles.container}>
                        <Image
                            source={require('../../../assets/logo1.png')}
                            style={styles.logo}
                        />

                        <Text style={styles.title}>Welcome Back!</Text>
                        <Text style={styles.subtitle}>
                            Smooth Access, Stronger Business
                        </Text>

                        {/* Email or Mobile Input */}
                        <View style={styles.inputContainer}>
                            <TextInput
                                style={[
                                    styles.input,
                                    {
                                        borderColor: isEmailFocused
                                            ? '#00A651'
                                            : '#B2B2B2',
                                    },
                                ]}
                                placeholder="Email address or mobile number"
                                placeholderTextColor="#949494"
                                value={emailOrMobile}
                                onChangeText={text => {
                                    setEmailOrMobile(text);

                                    if (errors.emailOrMobile) {
                                        setErrors(previousErrors => ({
                                            ...previousErrors,
                                            emailOrMobile: '',
                                        }));
                                    }
                                }}
                                keyboardType="email-address"
                                autoCapitalize="none"
                                autoCorrect={false}
                                onFocus={() => setIsEmailFocused(true)}
                                onBlur={() => setIsEmailFocused(false)}
                            />

                            <Image
                                source={require('../../../assets/logicon.png')}
                                style={{
                                    position: 'absolute',
                                    left: 15,
                                    top: 13,
                                }}
                            />
                        </View>

                        {errors.emailOrMobile ? (
                            <Text style={styles.errorText}>
                                {errors.emailOrMobile}
                            </Text>
                        ) : null}

                        {/* Password Input */}
                        <View style={styles.inputContainer}>
                            <TextInput
                                style={[
                                    styles.input,
                                    {
                                        borderColor: isPasswordFocused
                                            ? '#00A651'
                                            : '#B2B2B2',
                                    },
                                ]}
                                placeholder="Password"
                                secureTextEntry={!passwordVisible}
                                value={password}
                                onChangeText={text => {
                                    setPassword(text);

                                    if (errors.password) {
                                        setErrors(previousErrors => ({
                                            ...previousErrors,
                                            password: '',
                                        }));
                                    }
                                }}
                                onFocus={() => setIsPasswordFocused(true)}
                                onBlur={() => setIsPasswordFocused(false)}
                            />
                            <Image
                                source={require('../../../assets/logicon2.png')}
                                style={{
                                    position: 'absolute',
                                    left: 15,
                                    top: 13,
                                }}
                            />
                            <TouchableOpacity
                                onPress={() =>
                                    setPasswordVisible(!passwordVisible)
                                }
                                style={{
                                    position: 'absolute',
                                    right: 15,
                                    top: 13,
                                }}
                            >
                                <Icon
                                    name={
                                        passwordVisible
                                            ? 'eye-off-outline'
                                            : 'eye-outline'
                                    }
                                    size={20}
                                    color="#CECECE"
                                />
                            </TouchableOpacity>
                        </View>
                        {errors.password ? (
                            <Text style={styles.errorText}>
                                {errors.password}
                            </Text>
                        ) : null}

                        {/* Forgot Password */}
                        <TouchableOpacity
                            style={styles.forgotPass}
                            onPress={() => setForgotModalVisible(true)}
                        >
                            <Image
                                source={require('../../../assets/log-info.png')}
                            />
                            <Text style={styles.forgotPassword}>
                                {' '}
                                Forgot password?
                            </Text>
                        </TouchableOpacity>

                        {/* Login Button */}
                        <TouchableOpacity
                            style={[
                                styles.loginButton,
                                loginLoading && { opacity: 0.7 },
                            ]}
                            disabled={loginLoading}
                            onPress={handleLogin}
                        >
                            <Image
                                source={require('../../../assets/login.png')}
                            />
                            <Text style={styles.loginText}>
                                {loginLoading ? ' Logging in...' : ' Login'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>

                {/* Forgot Password Modal */}
                <Modal
                    transparent={true}
                    visible={forgotModalVisible}
                    animationType="slide"
                    onRequestClose={() => setForgotModalVisible(false)}
                >
                    <View style={styles.modalOverlay}>
                        <View style={styles.modalContainer}>
                            <TouchableOpacity
                                style={styles.modalClose}
                                onPress={() => setForgotModalVisible(false)}
                            >
                                <Text style={styles.closeIcon}>✕</Text>
                            </TouchableOpacity>
                            <Text style={styles.modalTitle}>
                                Forgot Password?
                            </Text>
                            <Text style={styles.modalSubtitle}>
                                Enter your mobile number to receive an OTP and{' '}
                                {'\n'}reset your password
                            </Text>

                            <View style={styles.inputContainer}>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Enter Your Mobile Number"
                                    keyboardType="phone-pad"
                                    value={mobileNumber}
                                    onChangeText={setMobileNumber}
                                />
                                <Image
                                    source={require('../../../assets/key.png')}
                                    style={{
                                        position: 'absolute',
                                        left: 15,
                                        top: 13,
                                    }}
                                />
                            </View>

                            <TouchableOpacity
                                style={styles.continueButton}
                                onPress={handleForgotContinue}
                            >
                                <Text style={styles.continueText}>
                                    Continue
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </Modal>

                {/* Reset Password Modal */}
                <Modal
                    transparent={true}
                    visible={resetPasswordModal}
                    animationType="slide"
                    onRequestClose={() => setResetPasswordModal(false)}
                >
                    <View style={styles.modalOverlay}>
                        <View style={styles.modalContainer}>
                            <TouchableOpacity
                                style={styles.modalClose}
                                onPress={() => setResetPasswordModal(false)}
                            >
                                <Text style={styles.closeIcon}>✕</Text>
                            </TouchableOpacity>

                            <Text style={styles.modalTitle}>
                                Reset Password
                            </Text>
                            <Text style={styles.modalSubtitle}>
                                Create and confirm your new password to ensure
                                secure login to your account
                            </Text>

                            {/* Old Password */}
                            <View style={styles.inputContainer}>
                                <TextInput
                                    style={[
                                        styles.input,
                                        focusedInput === 'old' && {
                                            borderColor: '#00A651',
                                            borderWidth: 1,
                                        },
                                    ]}
                                    placeholder="Old Password"
                                    secureTextEntry
                                    value={oldPassword}
                                    onChangeText={setOldPassword}
                                    onFocus={() => setFocusedInput('old')}
                                    onBlur={() => setFocusedInput(null)}
                                />
                                <Image
                                    source={require('../../../assets/logicon2.png')}
                                    style={{
                                        position: 'absolute',
                                        left: 15,
                                        top: 13,
                                    }}
                                />
                            </View>

                            {/* New Password */}
                            <View style={styles.inputContainer}>
                                <TextInput
                                    style={[
                                        styles.input,
                                        focusedInput === 'new' && {
                                            borderColor: '#00A651',
                                            borderWidth: 1,
                                        },
                                    ]}
                                    placeholder="New Password"
                                    secureTextEntry
                                    value={newPassword}
                                    onChangeText={setNewPassword}
                                    onFocus={() => setFocusedInput('new')}
                                    onBlur={() => setFocusedInput(null)}
                                />
                                <Image
                                    source={require('../../../assets/logicon2.png')}
                                    style={{
                                        position: 'absolute',
                                        left: 15,
                                        top: 13,
                                    }}
                                />
                            </View>

                            <TouchableOpacity
                                style={styles.continueButton}
                                onPress={handleResetSave}
                            >
                                <Text style={styles.continueText}>Save</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </Modal>

                {/* Common Alert Modal */}
                <AlertModal
                    visible={alertState.visible}
                    type={alertState.type}
                    message={alertState.message}
                    onClose={closeAlert}
                />
            </ImageBackground>
        </KeyboardAvoidingView>
    );
}

export default Login;

const styles = StyleSheet.create({
    errorText: {
        color: 'red',
        fontSize: 12,
        marginBottom: 10,
        marginLeft: 10,
    },
    background: {
        flex: 1,
        padding: 16,
    },
    container: {
        flex: 1,
        justifyContent: 'center',
    },
    logo: {
        marginHorizontal: 'auto',
        marginBottom: 35,
    },
    title: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 24,
        lineHeight: 26,
        color: '#333333',
        textAlign: 'center',
        marginBottom: 10,
    },
    subtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        lineHeight: 15,
        color: '#949494',
        textAlign: 'center',
        marginBottom: 30,
    },
    inputContainer: {
        position: 'relative',
    },
    input: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12,
        borderWidth: 1,
        color: '#949494',
        borderRadius: 10,
        height: 48,
        marginBottom: 14,
        paddingHorizontal: 15,
        paddingLeft: 50,
    },
    forgotPass: {
        flexDirection: 'row',
        marginBottom: 14,
    },
    forgotPassword: {
        fontFamily: 'Poppins-Medium',
        fontSize: 11,
        color: '#060606',
    },
    loginButton: {
        flexDirection: 'row',
        justifyContent: 'center',
        backgroundColor: '#00A651',
        width: '100%',
        padding: 16,
        borderRadius: 10,
    },
    loginText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: '#ffffff',
        marginLeft: 8,
    },

    // Modal
    modalOverlay: {
        position: 'absolute',
        bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.3)',
        flex: 1,
        width: '100%',
        height: '100%',
        justifyContent: 'flex-end',
    },
    modalContainer: {
        backgroundColor: '#fff',
        paddingHorizontal: 16,
        paddingTop: 45,
        paddingBottom: 60,
        borderTopLeftRadius: 25,
        borderTopRightRadius: 25,
    },
    modalClose: {
        width: 23,
        height: 23,
        backgroundColor: '#000',
        borderRadius: 12.5,
        justifyContent: 'center',
        alignItems: 'center',
        position: 'absolute',
        top: -27,
        left: '50%',
        marginLeft: -11.5,
    },
    closeIcon: {
        fontSize: 11,
        color: '#fff',
    },
    modalTitle: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 16,
        lineHeight: 18,
        color: '#535353',
        marginBottom: 10,
    },
    modalSubtitle: {
        fontFamily: 'Poppins-Regular',
        fontSize: 11,
        lineHeight: 13,
        color: '#535353',
        marginBottom: 15,
    },
    continueButton: {
        backgroundColor: '#00A651',
        width: '100%',
        padding: 16,
        borderRadius: 10,
    },
    continueText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: '#fff',
        textAlign: 'center',
    },
});