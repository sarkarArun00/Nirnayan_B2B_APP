import React, { useState } from 'react';
import { useNavigation, useRoute } from '@react-navigation/native';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  ImageBackground,
  TouchableOpacity,
  Image,
  StyleSheet,
  Modal,
} from 'react-native';
import { GlobalStyles } from '../../GlobalStyles';
import Ionicons from 'react-native-vector-icons/Ionicons';

function TrackingInvestigation() {
  const navigation = useNavigation();
  const route = useRoute();

  // Data sent from TrackingSample -> More Info
  const { requestId, trackingData } = route.params || {};
  const patientMappings = trackingData?.patient_mappings || [];

  const [modalVisible, setModalVisible] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);

  const openPatientModal = patient => {
    setSelectedPatient(patient);
    setModalVisible(true);
  };

  const closeModal = () => {
    setModalVisible(false);
    setSelectedPatient(null);
  };

  const getGender = g => (g === 'M' ? 'M' : g === 'F' ? 'F' : g || '');

  // Remarks (adjust the field name to match your API)
  const remarks = trackingData?.remarks || trackingData?.remark || '';

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }}>
        <ImageBackground
          source={require('../../../assets/partnerbg.png')}
          style={GlobalStyles.background}
          resizeMode="stretch"
        >
          <View style={GlobalStyles.flexdv}>
            <TouchableOpacity
              style={GlobalStyles.leftArrow}
              onPress={() => navigation.goBack()}
            >
              <View style={GlobalStyles.arrowBox}>
                <Image source={require('../../../assets/arrow1.png')} />
              </View>
              <Text style={GlobalStyles.titleText}>More Details</Text>
            </TouchableOpacity>
            <View style={GlobalStyles.rightSection}>
              <TouchableOpacity style={{ position: 'relative' }}>
                <Image source={require('../../../assets/notification.png')} />
                <View style={GlobalStyles.notiDot}></View>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => navigation.navigate('Profile')}>
                <Image source={require('../../../assets/menu-bar.png')} />
              </TouchableOpacity>
            </View>
          </View>
        </ImageBackground>

        <View style={{ paddingHorizontal: 16 }}>
          <Text style={styles.ptTitle}>Patient Details</Text>

          {!!trackingData?.requestId && (
            <Text style={styles.reqIdText}>
              Request ID: {trackingData.requestId}
            </Text>
          )}
          {patientMappings.length === 0 ? (
            <Text style={styles.emptyText}>No patient details found</Text>
          ) : (
            patientMappings.map((patient, index) => (
              <TouchableOpacity
                key={`${patient.patient_id}-${patient.investigation_id}-${index}`}
                style={styles.pdBox}
                onPress={() => openPatientModal(patient)}
              >
                <View style={styles.pdBoxLeft}>
                  <Image
                    source={require('../../../assets/user.png')}
                    style={styles.pdBoxIcon}
                  />
                  <View style={styles.pdBoxRight}>
                    <Text style={styles.nameText}>
                      {patient.patient_name?.trim()}{' '}
                      <Text style={styles.subText}>
                        ({patient.age}/{getGender(patient.gender)})
                      </Text>
                    </Text>
                    <Text style={styles.idText}>{patient.patient_id}</Text>
                  </View>
                </View>
                <View style={styles.rightArrowIcon}>
                  <Ionicons name="chevron-forward" size={16} color="#000" />
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>

        {!!remarks && (
          <View style={styles.remBox}>
            <Text style={styles.remTitle}>Remarks</Text>
            <Text style={styles.remDesc}>{remarks}</Text>
          </View>
        )}

        {/* Investigation details modal (for the tapped patient) */}
        <Modal
          transparent={true}
          visible={modalVisible}
          animationType="slide"
          onRequestClose={closeModal}
        >
          <View style={GlobalStyles.modalOverlay}>
            <View style={GlobalStyles.modalContainer}>
              <TouchableOpacity
                style={GlobalStyles.modalClose}
                onPress={closeModal}
              >
                <Text style={GlobalStyles.closeIcon}>✕</Text>
              </TouchableOpacity>

              <Text style={GlobalStyles.mdlTitle2}>Investigation Details</Text>

              {/* Patient info */}
              <View style={styles.patientInfoBox}>
                <Text style={styles.patientInfoName}>
                  {selectedPatient?.patient_name?.trim()}
                </Text>
                <Text style={styles.patientMeta}>
                  Patient ID: {selectedPatient?.patient_id}
                </Text>
                <Text style={styles.patientMeta}>
                  DOB: {selectedPatient?.dob}
                </Text>
                <Text style={styles.patientMeta}>
                  Age: {selectedPatient?.age}
                </Text>
                <Text style={styles.patientMeta}>
                  Investigation ID: {selectedPatient?.investigation_id}
                </Text>
              </View>

              <ScrollView
                style={{ maxHeight: 320 }}
                showsVerticalScrollIndicator={false}
              >
                {(selectedPatient?.investigation_name || []).map(
                  (testName, idx) => (
                    <View key={`${testName}-${idx}`} style={styles.invCard}>
                      <View style={styles.invCardIconWrap}>
                        <Image
                          source={require('../../../assets/test-tube.png')}
                          style={styles.invCardIcon}
                        />
                      </View>
                      <View style={{ paddingLeft: 10, flex: 1 }}>
                        <Text style={styles.invCardTitle}>{testName}</Text>
                      </View>
                    </View>
                  ),
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      </ScrollView>
    </SafeAreaView>
  );
}

export default TrackingInvestigation;

const styles = StyleSheet.create({
  reqIdText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 13,
    color: '#2C68FF',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    color: '#9F9F9F',
    marginTop: 14,
  },
  remBox: {
    borderWidth: 1,
    borderColor: '#EEEEEE',
    borderRadius: 6,
    marginTop: 20,
    marginHorizontal: 16,
    padding: 10,
  },
  ptTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 16,
    lineHeight: 20,
    color: '#000',
    marginBottom: 2,
  },
  remTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 16,
    lineHeight: 20,
    color: '#000',
    marginBottom: 10,
  },
  remDesc: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    lineHeight: 18,
    color: '#9F9F9F',
  },
  pdBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EEEEEE',
    borderRadius: 5,
    padding: 10,
    marginTop: 14,
  },
  pdBoxIcon: { width: 24, height: 24, resizeMode: 'contain' },
  pdBoxLeft: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  pdBoxRight: { flex: 1, paddingLeft: 12 },
  nameText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 13,
    lineHeight: 16,
    color: '#000',
    marginBottom: 4,
  },
  subText: { color: '#9F9F9F' },
  idText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 15,
    color: '#00A651',
  },
  rightArrowIcon: {
    width: 24,
    height: 24,
    backgroundColor: '#F5F5F5',
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Modal
  patientInfoBox: {
    backgroundColor: '#F7F7F7',
    borderLeftWidth: 3,
    borderLeftColor: '#00A635',
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
  },
  patientInfoName: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    color: '#000',
    marginBottom: 2,
  },
  patientMeta: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    lineHeight: 17,
    color: '#555',
  },
  invCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EEEEEE',
    borderRadius: 5,
    marginTop: 14,
    padding: 10,
  },
  invCardIconWrap: {
    width: 50,
    height: 50,
    borderRadius: 5,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#00A65115',
    borderWidth: 1,
    borderColor: '#00A65125',
  },
  invCardIcon: {
    width: 30,
    height: 30,
    resizeMode: 'contain',
    tintColor: '#00A651',
  },
  invCardTitle: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    lineHeight: 14,
    color: '#000',
  },
});
