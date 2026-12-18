import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

/**
 * type: 'success' | 'error' | 'warning' | 'delete' | 'logout' | 'download'
 *
 * success / error / warning -> OK button            (onClose)
 * delete / logout           -> Confirm + Cancel     (onConfirm(true | false))
 * download                  -> View + Close         (onView, onClose)
 */
const AlertModal = ({ visible, type, message, onClose, onConfirm, onView }) => {
  const getTitle = () => {
    switch (type) {
      case 'success': return 'Success';
      case 'error': return 'Error';
      case 'warning': return 'Warning';
      case 'delete': return 'Confirm Delete';
      case 'logout': return 'Log Out';
      case 'download': return 'Download Successful';
      default: return 'Notice';
    }
  };

  const getColor = () => {
    switch (type) {
      case 'success': return '#00A635';
      case 'error': return '#D84242';
      case 'warning': return '#DFCD00';
      case 'delete': return '#D84242';
      case 'logout': return '#D84242';
      case 'download': return '#00A635';
      default: return '#28a745';
    }
  };

  const getGradientColors = () => {
    switch (type) {
      case 'success': return ['#CCFFDC', '#ffffff'];
      case 'error': return ['#FFC2C3', '#ffffff'];
      case 'warning': return ['#FFEBCC', '#ffffff'];
      case 'delete': return ['#FFCCCC', '#ffffff'];
      case 'logout': return ['#FFEBCC', '#ffffff'];
      case 'download': return ['#CCFFDC', '#ffffff'];
      default: return ['#CCFFDC', '#ffffff'];
    }
  };

  const getImage = () => {
    switch (type) {
      case 'success': return require('../../assets/success.png');
      case 'error': return require('../../assets/error.png');
      case 'warning': return require('../../assets/warning2.png');
      case 'delete': return require('../../assets/delete2.png');
      case 'logout': return require('../../assets/warning2.png'); // or your own logout icon
      case 'download': return require('../../assets/success.png');
      default: return require('../../assets/success.png');
    }
  };

  const isConfirmType = type === 'delete' || type === 'logout';
  const isDownloadType = type === 'download';
  const confirmLabel = type === 'logout' ? 'Yes, Log Out' : 'Yes, Delete';

  const color = getColor();

  const renderButtons = () => {
    if (isConfirmType) {
      return (
        <>
          <TouchableOpacity
            style={[styles.okButton, { backgroundColor: color }]}
            onPress={() => onConfirm?.(true)}
          >
            <Text style={styles.okButtonText}>{confirmLabel}</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => onConfirm?.(false)}>
            <Text style={styles.secondaryText}>Cancel</Text>
          </TouchableOpacity>
        </>
      );
    }

    if (isDownloadType) {
      return (
        <>
          <TouchableOpacity
            style={[styles.okButton, { backgroundColor: color }]}
            onPress={onView}
          >
            <Text style={styles.okButtonText}>View</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={onClose}>
            <Text style={styles.secondaryText}>Close</Text>
          </TouchableOpacity>
        </>
      );
    }

    return (
      <TouchableOpacity
        style={[styles.okButton, { backgroundColor: color }]}
        onPress={onClose}
      >
        <Text style={styles.okButtonText}>OK</Text>
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      transparent={true}
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.modalContainer}>
          <LinearGradient
            colors={getGradientColors()}
            style={{ width: '100%', padding: 40 }}
          >
            <Image
              source={getImage()}
              style={{
                width: 50,
                height: 50,
                resizeMode: 'contain',
                alignSelf: 'center',
                marginBottom: 20,
              }}
            />
            <Text style={styles.title}>{getTitle()}</Text>
            <Text style={styles.message}>{message}</Text>
            {renderButtons()}
          </LinearGradient>
        </View>
      </View>
    </Modal>
  );
};
export default AlertModal;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    width: '80%',
    backgroundColor: '#ffffff',
    borderRadius: 40,
    overflow: 'hidden',
    alignItems: 'center',
  },
  title: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 18,
    lineHeight: 20,
    color: '#3D3D3D',
    textAlign: 'center',
    marginBottom: 5,
  },
  message: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    color: '#3D3D3D',
    textAlign: 'center',
    marginBottom: 12,
  },
  okButton: {
    paddingVertical: 13,
    paddingHorizontal: 30,
    borderRadius: 25,
    alignSelf: 'center',
  },
  okButtonText: {
    fontFamily: 'Poppins-SemiBold',
    color: '#ffffff',
    fontSize: 13,
    textAlign: 'center',
  },
  secondaryText: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 13,
    color: '#989898',
    textAlign: 'center',
    paddingTop: 15,
  },
});