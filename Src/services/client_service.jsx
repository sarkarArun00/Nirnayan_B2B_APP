import BASE_API_URL from './API';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { globalApiClient, apiClient } from './API';
import { getSession } from '../utils/session'; // adjust path
// Define the API service functions
const ClientService = {
  // Profile Section Start //

  // Get Client
  getClientById: async data => {
    try {
      const response = await apiClient.post(
        'global/client/getClientById',
        data,
      );
      return response.data;
    } catch (error) {
      console.log('error response:', error.response?.data);
      throw error; // re-throw original error
    }
  },

  // Invoice Section Start in Dashboard //
  getAllInvoices: async clientId => {
    try {
      const response = await apiClient.get('accounts/invoice/getAll', {
        params: { clientId },
      });

      // Return the full payload: { other_data, invoices }
      return response.data?.data ?? response.data;
    } catch (error) {
      console.log('getAllInvoices error:', error.response?.data || error);
      throw error;
    }
  },

  getPartnerRegistrations: async payload => {
    try {
      // payload = { fromDate, toDate } coming from the home page filter
      const response = await apiClient.post(
        'client/service-registration/partner-registrations',
        payload,
      );

      return response.data?.data ?? response.data;
    } catch (error) {
      console.log(
        'getPartnerRegistrations error:',
        error.response?.data || error,
      );
      throw error;
    }
  },
  getDashboardData: async ({ clientId, fromDate, toDate }) => {
    try {
      const response = await apiClient.get(
        'client/service-registration/get-dashboard-data',
        { params: { clientId, fromDate, toDate } },
      );
      return response.data?.data ?? response.data;
    } catch (error) {
      console.log(
        'getDashboardData error:',
        error.response?.data || error.message,
      );
      throw error;
    }
  },
  createRegistration: async payload => {
    try {
      const response = await apiClient.post(
        'client/service-registration/createRegistration',
        payload,
      );

      console.log(
        'Registration API Response:',
        JSON.stringify(response.data, null, 2),
      );

      return response.data;
    } catch (error) {
      console.log(
        'Create Registration Error:',
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  getAllTicketSubjects: async () => {
    try {
      const response = await apiClient.get(
        'global/ticket-v2/getAllticketSubjects',
      );
      console.log('Subjects Response:', JSON.stringify(response.data, null, 2));
      return response.data;
    } catch (error) {
      console.log(
        'Subjects Error:',
        error.response?.status,
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  createTicket: async payload => {
    try {
      const response = await apiClient.post(
        'global/ticket-v2/createTicket',
        payload,
      );
      console.log(
        'Create Ticket Response:',
        JSON.stringify(response.data, null, 2),
      );
      return response.data;
    } catch (error) {
      console.log(
        'Create Ticket Error:',
        error.response?.status,
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  addTicketComment: async formData => {
    try {
      const response = await apiClient.post(
        'global/ticket-v2/addComment',
        formData,
        {
          headers: {
            Accept: 'application/json',
            'Content-Type': 'multipart/form-data',
          },
        },
      );

      console.log(
        'Add Ticket Comment Response:',
        JSON.stringify(response.data, null, 2),
      );

      return response.data;
    } catch (error) {
      console.log(
        'Add Ticket Comment API Error:',
        error.response?.status,
        error.response?.data || error.message,
      );

      throw error;
    }
  },

  getTicketList: async () => {
    try {
      const response = await apiClient.get('global/ticket-v2/list', {
        params: {
          view: 'client',
        },
      });

      console.log(
        'Ticket List Response:',
        JSON.stringify(response.data, null, 2),
      );

      return response.data;
    } catch (error) {
      console.log(
        'Ticket List API Error:',
        error.response?.status,
        error.response?.data || error.message,
      );

      throw error;
    }
  },

  getComments: async ticketId => {
    try {
      const response = await apiClient.get('global/ticket-v2/getComments', {
        params: { ticketId },
      });
      console.log(
        'Ticket Comments Response:',
        JSON.stringify(response.data, null, 2),
      );
      return response.data;
    } catch (error) {
      console.log(
        'Ticket Comments API Error:',
        error.response?.status,
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  // Add these methods inside your ClientService object (next to getTicketList / getTicketById / getComments)

  getTicketHistory: async ticketId => {
    try {
      const response = await apiClient.get(
        `global/ticket-v2/${ticketId}/history`,
      );
      console.log(
        'Ticket History Response:',
        JSON.stringify(response.data, null, 2),
      );
      return response.data;
    } catch (error) {
      console.log(
        'Ticket History API Error:',
        error.response?.status,
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  closeTicket: async ticketId => {
    const response = await apiClient.put(
      `global/ticket-v2/${ticketId}/close`,
      {},
    );
    return response.data;
  },
  reopenTicket: async ticketId => {
    const response = await apiClient.put(
      `global/ticket-v2/${ticketId}/reopen`,
      {},
    );
    return response.data;
  },

  // attachments = [{ uri, type, fileName }]  (optional)
  addComment: async ({ ticketId, comment, attachments = [] }) => {
    try {
      const formData = new FormData();
      formData.append('userType', 'client');
      formData.append('comment', comment);
      formData.append('ticketId', String(ticketId));

      attachments.forEach((file, index) => {
        formData.append('ticket_attachments', {
          uri: file.uri,
          type: file.type || 'image/jpeg',
          name:
            file.fileName ||
            file.name ||
            `attachment_${Date.now()}_${index}.jpg`,
        });
      });

      const response = await apiClient.post(
        'global/ticket-v2/addComment',
        formData,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
        },
      );
      console.log(
        'Add Comment Response:',
        JSON.stringify(response.data, null, 2),
      );
      return response.data;
    } catch (error) {
      console.log(
        'Add Comment API Error:',
        error.response?.status,
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  getTicketById: async ticketId => {
    try {
      const response = await apiClient.get(
        `global/ticket-v2/getTicketById/${ticketId}`,
      );
      console.log(
        'Ticket Details Response:',
        JSON.stringify(response.data, null, 2),
      );
      return response.data;
    } catch (error) {
      console.log(
        'Ticket Details API Error:',
        error.response?.status,
        error.response?.data || error.message,
      );
      throw error;
    }
  },
  getAllB2BRegistration: async () => {
    try {
      const response = await apiClient.get(
        'client/service-registration/getAllB2BRegistration',
      );
      console.log(
        'B2B Registration Response:',
        JSON.stringify(response.data, null, 2),
      );
      return response.data;
    } catch (error) {
      console.log(
        'B2B Registration Error:',
        error.response?.status,
        error.response?.data || error.message,
      );
      throw error;
    }
  },
  getPatientRegistrations: async payload => {
    try {
      // payload = { fromDate, toDate } coming from the home page filter
      const response = await apiClient.post(
        'client/service-registration/patient/create',
        payload,
      );

      return response.data?.data ?? response.data;
    } catch (error) {
      console.log(
        'getPatientRegistrations error:',
        error.response?.data || error,
      );
      throw error;
    }
  },

  // ---------- Download Report API ---------- //
  downloadReport: async registrationIds => {
    try {
      console.log('Download Report Registration IDs:', registrationIds);

      const response = await apiClient.post(
        'client/service-registration/download-report',
        {
          registrationIds: registrationIds,
        },
      );

      console.log(
        'Download Report API Response:',
        JSON.stringify(response.data, null, 2),
      );

      return response.data;
    } catch (error) {
      console.log(
        'Download Report API Error:',
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  uploadDocument: async (serviceRegistrationId, documentType, file) => {
    try {
      const token = await AsyncStorage.getItem('token');

      const formData = new FormData();

      formData.append('service_registration_id', String(serviceRegistrationId));

      formData.append('document_type', documentType);

      formData.append('file', {
        uri: file.uri,
        name: file.name,
        type: file.type,
      });

      console.log('Upload ID:', serviceRegistrationId);
      console.log('Document Type:', documentType);
      console.log('File:', file.name);

      const response = await apiClient.post(
        'client/service-registration/upload-document',
        formData,
        {
          headers: {
            Accept: 'application/json',
            'Content-Type': 'multipart/form-data',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        },
      );

      console.log('UPLOAD RESPONSE:', response.data);

      return response.data;
    } catch (error) {
      console.log('UPLOAD ERROR:', error.response?.data || error.message);
      throw error;
    }
  },

  // ---------- Reports ---------- //

  // getReportData: async params => {
  //   try {
  //     console.log('Report API Params:', params);

  //     const response = await apiClient.post(
  //       'client/service-registration/report-data',
  //       {
  //         params,
  //       },
  //     );

  //     console.log(
  //       'Report API Response:',
  //       JSON.stringify(response.data, null, 2),
  //     );

  //     return response.data?.data ?? response.data;
  //   } catch (error) {
  //     console.log(
  //       'getReportData error:',
  //       error.response?.data || error.message,
  //     );

  //     throw error;
  //   }
  // },

  getReportData: async ({
    clientId,
    fromDate,
    toDate,
    limit = 10,
    page = 1,
  }) => {
    try {
      // IMPORTANT: send a FLAT body. Do NOT wrap it in { params }.
      const payload = {
        clientId: String(clientId),
        fromDate,
        toDate,
        limit,
        page,
      };

      console.log('Report API Payload:', payload);

      const response = await apiClient.post(
        'client/service-registration/report-data',
        payload,
      );

      console.log(
        'Report API Response:',
        JSON.stringify(response.data, null, 2),
      );

      // Return the full body so the screen can read data + total_count
      return response.data;
    } catch (error) {
      console.log(
        'getReportData error:',
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  // ---------- Referring Doctors ---------- //

  // Get all referring doctors
  getAllReferDoctors: async params => {
    try {
      const response = await apiClient.get('global/doctor/refer-doctor/all', {
        params, // e.g. { clientId }
      });
      return response.data?.data ?? response.data;
    } catch (error) {
      console.log('getAllReferDoctors error:', error.response?.data || error);
      throw error;
    }
  },

  // Add a referring doctor
  addReferDoctor: async data => {
    try {
      const response = await apiClient.post(
        'global/doctor/refer-doctor/add',
        data,
      );
      return response.data;
    } catch (error) {
      console.log('addReferDoctor error:', error.response?.data || error);
      throw error;
    }
  },

  // ---------- Partners ---------- //

  getAllPartners: async params => {
    try {
      const response = await apiClient.get('client/partner/getAllPartners', {
        params,
      });
      return response.data?.data ?? response.data;
    } catch (error) {
      console.log('getAllPartners error:', error.response?.data || error);
      throw error;
    }
  },

  // Add New Partner
  addNewPartner: async payload => {
    try {
      console.log('Add New Partner Payload:', JSON.stringify(payload, null, 2));

      const response = await apiClient.post(
        'client/partner/addNewPartner',
        payload,
      );

      console.log(
        'Add New Partner Response:',
        JSON.stringify(response.data, null, 2),
      );

      return response.data;
    } catch (error) {
      console.log(
        'Add New Partner API Error:',
        error.response?.data || error.message,
      );

      throw error;
    }
  },

  // Get Partner By ID
  getPartnerById: async payload => {
    try {
      console.log('Get Partner By ID Payload:', payload);

      const response = await apiClient.post(
        'client/partner/getPartnerById',
        payload,
      );

      console.log(
        'Get Partner By ID Response:',
        JSON.stringify(response.data, null, 2),
      );

      return response.data;
    } catch (error) {
      console.log(
        'Get Partner By ID Error:',
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  // Update Partner
  updatePartner: async payload => {
    try {
      const response = await apiClient.post(
        'client/partner/updatePartner',
        payload,
      );

      console.log(
        'Update Partner Response:',
        JSON.stringify(response.data, null, 2),
      );

      return response.data;
    } catch (error) {
      console.log(
        'Update Partner Error:',
        error.response?.data || error.message,
      );
      throw error;
    }
  },
  // Delete Partner
  deletePartner: async payload => {
    try {
      const response = await apiClient.post(
        'client/partner/deletePartner',
        payload,
      );

      console.log(
        'Delete Partner Response:',
        JSON.stringify(response.data, null, 2),
      );

      return response.data;
    } catch (error) {
      console.log(
        'Delete Partner Error:',
        error.response?.data || error.message,
      );
      throw error;
    }
  },
  // ---------- B2B Registrations ---------- //

  // payload = { fromDate, toDate, ... } (assumed POST, like partner-registrations)
  getAllB2BRegistration: async params => {
    try {
      const response = await apiClient.get(
        'client/service-registration/getAllB2BRegistration',
        { params }, // fromDate, toDate, clientId, centreId
      );
      return response.data?.data ?? response.data;
    } catch (error) {
      console.log(
        'getAllB2BRegistration error:',
        error.response?.data || error,
      );
      throw error;
    }
  },

  getRoundsByClientDate: async params => {
    try {
      const response = await apiClient.get(
        'operation/route/getRoundsByClientDate',
        { params },
      );

      return response.data?.data ?? response.data;
    } catch (error) {
      console.log(
        'getRoundsByClientDate error:',
        error.response?.data || error,
      );
      throw error;
    }
  },

  getRequestedSample: async params => {
    try {
      const response = await apiClient.get(
        'operation/b2b/b2b-client/getRequestedSample',
        { params },
      );

      return response.data?.data ?? response.data;
    } catch (error) {
      console.log('getRequestedSample error:', error.response?.data || error);
      throw error;
    }
  },
  addSampleRequest: async payload => {
    try {
      const response = await apiClient.post(
        'operation/b2b/b2b-client/addSampleRequest',
        payload,
      );

      return response.data;
    } catch (error) {
      console.log('addSampleRequest error:', error.response?.data || error);
      throw error;
    }
  },

getOverdueInvoices: async clientId => {
  try {
    const response = await apiClient.get(
      `accounts/invoice/getOverdueInvoices/${clientId}`,
    );

    return response.data; // { status, message, data: [], success }
  } catch (error) {
    console.log('getOverdueInvoices error:', error.response?.data || error);
    throw error;
  }
},

  // POST: Delete Sample Request
deleteSampleRequest: async payload => {
  try {
    console.log('========== DELETE SAMPLE REQUEST API ==========');
    console.log('Request Payload:', JSON.stringify(payload, null, 2));

    const response = await apiClient.post(
      '/operation/b2b/b2b-client/deleteSampleRequest',
      payload, // { id: 110 }
    );

    console.log(
      'Delete Response:',
      JSON.stringify(response.data, null, 2),
    );

    return response.data;
  } catch (error) {
    console.log('========== DELETE SAMPLE REQUEST ERROR ==========');
    console.log('Error Status:', error.response?.status);
    console.log(
      'Error Response:',
      JSON.stringify(error.response?.data, null, 2),
    );
    throw error;
  }
},
  //PatientEditRequest
  getPatientEditRequest: async payload => {
    try {
      const response = await apiClient.post('/approval/request', payload);

      return response.data;
    } catch (error) {
      console.log(
        'getPatientEditRequest error:',
        error.response?.data || error,
      );
      throw error;
    }
  },

  // ---------- Notifications ---------- //

  // getGeneralNotifications: async params => {
  //   try {
  //     const response = await apiClient.get(
  //       'global/notifications/getGeneralNotificationV2',
  //       { params },
  //     );
  //     return response.data?.data ?? response.data;
  //   } catch (error) {
  //     console.log(
  //       'getGeneralNotifications error:',
  //       error.response?.data || error,
  //     );
  //     throw error;
  //   }
  // },
  getAllPartners: async clientId => {
    try {
      const response = await apiClient.get(
        `client/partner/getAllPartners/${clientId}`,
      );

      return response.data;
    } catch (error) {
      console.log(
        'Get All Partners API Error:',
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  getPartnerLedger: async payload => {
    try {
      const response = await apiClient.post(
        'client/service-registration/partner-ledger',
        payload,
      );

      return response.data;
    } catch (error) {
      console.log(
        'Partner Ledger API Error:',
        error.response?.data || error.message,
      );
      throw error;
    }
  },
  // receivePartnerPayment: async payload => {
  //   const res = await api.post(
  //     '/client/service-registration/partner/receive-payment',
  //     payload,
  //   );
  //   return res.data;
  // },

  updatePatientPayment: async (registrationId, payload) => {
    try {
      const response = await apiClient.post(
        `/client/service-registration/payment/update/${registrationId}`,
        payload,
      );
      console.log(
        'Patient Payment Response:',
        JSON.stringify(response.data, null, 2),
      );
      return response.data;
    } catch (error) {
      console.log(
        'Update Patient Payment Error:',
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  getTopPerformingPartners: async ({ from, to, limit = '1000' }) => {
    try {
      const response = await apiClient.post(
        '/client/service-registration/top-performing-partners',
        { from, to, limit },
      );
      console.log(
        'Top Performing Partners Response:',
        JSON.stringify(response.data, null, 2),
      );

      console.log(
        `Top Performing Partners (${from} to ${to}):`,
        JSON.stringify(response.data, null, 2),
      );
      return response.data;
    } catch (error) {
      console.log(
        'Top Performing Partners Error:',
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  getBusinessTrends: async (days = 7) => {
    try {
      const response = await apiClient.get(
        `/client/service-registration/business-trends?days=${days}`,
      );
      console.log(
        'Business Trends Response:',
        JSON.stringify(response.data, null, 2),
      );
      return response.data;
    } catch (error) {
      console.log(
        'Business Trends Error:',
        error.response?.data || error.message,
      );
      throw error;
    }
  },
  receivePartnerPayment: async payload => {
    try {
      console.log('Partner Payment Request:', JSON.stringify(payload, null, 2));

      const res = await apiClient.post(
        '/client/service-registration/partner/receive-payment',
        payload,
      );

      console.log(
        'Partner Payment Response:',
        JSON.stringify(res.data, null, 2),
      );

      return res.data;
    } catch (error) {
      console.log('Partner Payment API Error:', error.response?.data);
      console.log('HTTP Status:', error.response?.status);
      console.log('Error Message:', error.message);

      throw error;
    }
  },
  getRegistrationPdf: async id => {
    try {
      const response = await apiClient.get(
        `client/service-registration/pdf/${id}`,
        {
          responseType: 'blob',
        },
      );

      return response.data;
    } catch (error) {
      console.log(
        'Get Registration PDF API Error:',
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  sendWorkOrder: async payload => {
    try {
      const url =
        'https://lis.nirnayan.com/Nirnayan/Design/cronjob/WorkOrderAPI.aspx';

      const requestData = {
        APIUSER: '013d407166ec4fa56eb1e1f8cbe789d9',
        APIKEY: '013d407166ec4fa56eb1e1f8cbe789d9',
        ...payload,
      };

      console.log(
        'LIS WorkOrder Request:',
        JSON.stringify(requestData, null, 2),
      );

      const response = await axios.post(url, requestData, {
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      });

      console.log(
        'LIS WorkOrder Response:',
        JSON.stringify(response.data, null, 2),
      );

      return response.data;
    } catch (error) {
      console.log(
        'LIS WorkOrder API Error:',
        error.response?.data || error.message,
      );

      throw error;
    }
  },

  getInvestigationsByPartner: async Id => {
    try {
      const response = await apiClient.get(
        `client/partner-rate-test-mapping/investigations-by-partner/${Id}`,
      );
      return response.data;
    } catch (error) {
      console.log(
        'Partner investigations API error:',
        error?.response?.data || error.message,
      );
      throw error;
    }
  },

  getInvestigationsDetailsByClientId: async clientId => {
    try {
      const response = await apiClient.get(
        `global/rate/client_master_v2/getInvestigationsDetailsByClientId/${clientId}`,
      );
      return response.data;
    } catch (error) {
      console.log(
        'Client investigations API error:',
        error?.response?.data || error.message,
      );
      throw error;
    }
  },

  // Update Contact Profile
  updateContactProfile: async data => {
    try {
      const response = await apiClient.post(
        'global/client/updateClientLocation',
        data,
      );
      return response.data;
    } catch (error) {
      console.log('error response:', error.response?.data);
      throw error; // re-throw original error auth/changePassword
    }
  },

  // Update Password
  updatePassword: async data => {
    try {
      const response = await apiClient.post('auth/changePassword', data);
      return response.data;
    } catch (error) {
      console.log('error response:', error.response?.data);
      throw error; // re-throw original error
    }
  },
  getAllInvoicesPages: async () => {
    try {
      const session = await getSession();
      console.log('SESSION userData:', session.userData);

      const userData = session.userData;
      const clientId =
        userData?.clientId ??
        userData?.id ??
        userData?.client_id ??
        userData?.data?.id;
      console.log('clientId used:', clientId);

      if (!clientId) {
        throw new Error('Client ID not found.');
      }

      const response = await apiClient.get('accounts/invoice/getAll', {
        params: { clientId },
      });
      console.log('Invoices status:', response.status);

      return response.data?.data ?? response.data;
    } catch (error) {
      console.log(
        'getAllInvoices error:',
        error.response?.status,
        error.response?.data || error.message,
      );
      throw error;
    }
  },

  // ---------- B2C Ledger ---------- //
  // params = { client_id, page, limit, from_date, to_date }
  getLedgerByClient: async params => {
    try {
      const response = await apiClient.get(
        'accounts/b2c-ledger/getLedgerByClient',
        { params },
      );
      return response.data?.data ?? response.data; // { summary, list }
    } catch (error) {
      console.log('getLedgerByClient error:', error.response?.data || error);
      throw error;
    }
  },

  // ---------- Payment History ---------- //
  getPaymentHistory: async clientId => {
    try {
      const response = await apiClient.get(
        `accounts/payment/history/${clientId}`,
      );
      return response.data?.data ?? response.data; // array of payments
    } catch (error) {
      console.log('getPaymentHistory error:', error.response?.data || error);
      throw error;
    }
  },
  // Update Profile Picture
  updateProfilePicture: async formData => {
    try {
      const response = await apiClient.post(
        'auth/client/change-profile-picture',
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        },
      );
      return response.data;
    } catch (error) {
      console.log('error response:', error.response?.data);
      throw error;
    }
  },

  getPartnerDue: async partnerId => {
    try {
      const response = await apiClient.get(
        `client/service-registration/partner/${partnerId}/due`,
      );
      return response.data?.data ?? response.data;
    } catch (error) {
      console.log('getPartnerDue error:', error.response?.data || error);
      throw error;
    }
  },

  getPartnerDebitLedger: async partnerId => {
    try {
      const response = await apiClient.get(
        `client/service-registration/partner/${partnerId}/debit-ledger-only`,
      );
      return response.data?.data ?? response.data;
    } catch (error) {
      console.log(
        'getPartnerDebitLedger error:',
        error.response?.data || error,
      );
      throw error;
    }
  },

  getPartnerRecentCredits: async partnerId => {
    try {
      const response = await apiClient.get(
        `client/service-registration/partner/${partnerId}/recent-credits`,
      );
      return response.data?.data ?? response.data;
    } catch (error) {
      console.log(
        'getPartnerRecentCredits error:',
        error.response?.data || error,
      );
      throw error;
    }
  },

  // Profile Section End //

  getDenominations: async () => {
    try {
      const response = await apiClient.get(
        'accounts/master/denomination/getAll',
      );
      return response.data?.data ?? response.data;
    } catch (error) {
      console.log('getDenominations error:', error.response?.data || error);
      throw error;
    }
  },

  // 2) Banks
  getBanks: async () => {
    try {
      const response = await apiClient.get('accounts/master/bank/getAllBanks');
      return response.data?.data ?? response.data;
    } catch (error) {
      console.log('getBanks error:', error.response?.data || error);
      throw error;
    }
  },

  // 3) Logistics employees by centre ("Received by")
  getLogisticsByCentre: async centreId => {
    try {
      const response = await apiClient.post(
        'global/employee/getAllLogisticsByCentre',
        { centreId: String(centreId) },
      );
      return response.data?.data ?? response.data;
    } catch (error) {
      console.log('getLogisticsByCentre error:', error.response?.data || error);
      throw error;
    }
  },

  // 4) Invoices of a client (pending + overdue) and outstanding balance
  getClientInvoices: async (clientId, status = '1,5') => {
    try {
      const response = await apiClient.get('accounts/invoice/getAll', {
        params: { clientId, status },
      });
      return response.data?.data ?? response.data;
    } catch (error) {
      console.log('getClientInvoices error:', error.response?.data || error);
      throw error;
    }
  },
// Paste these two methods INSIDE your existing ClientService object
// (the same object that has getClientInvoices).
//
// const ClientService = {
//   getClientInvoices: async (...) => { ... },
//   ...paste below...
// };


getGeneralNotifications: async (page = 1, limit = 20) => {
  try {
    const response = await apiClient.get(
      'global/notifications/getGeneralNotificationV2',
      { params: { page, limit } },
    );

    // Return the FULL body (keeps `pagination`):
    // { status, success, data: [...], pagination: { total, page, limit, totalPages } }
    return response.data;
  } catch (error) {
    console.log('getGeneralNotifications error:', error.response?.data || error);
    throw error;
  }
},

// GET: Get Sample Request Details
getSampleRequest: async id => {
  try {
    console.log('========== GET SAMPLE REQUEST API ==========');
    console.log('Request Method: GET');
    console.log(
      'Request URL:',
      `/operation/b2b/b2b-client/getSampleRequest/${id}`,
    );
    console.log('Request ID:', id);

    const response = await apiClient.get(
      `/operation/b2b/b2b-client/getSampleRequest/${id}`,
    );

    console.log('========== GET SAMPLE REQUEST RESPONSE ==========');
    console.log('Status Code:', response.status);
    console.log('Response Headers:', response.headers);
    console.log(
      'Response Data:',
      JSON.stringify(response.data, null, 2),
    );

    return response.data;
  } catch (error) {
    console.log('========== GET SAMPLE REQUEST ERROR ==========');
    console.log('Error Message:', error.message);
    console.log('Error Code:', error.code);
    console.log('Error Status:', error.response?.status);
    console.log('Error Headers:', error.response?.headers);
    console.log(
      'Error Response:',
      JSON.stringify(error.response?.data, null, 2),
    );
    console.log('Full Error:', error);

    throw error;
  }
},

// POST: Update Sample Request
updateSampleRequest: async (id, payload) => {
  try {
    console.log('========== UPDATE SAMPLE REQUEST API ==========');
    console.log('Request Method: POST');
    console.log(
      'Request URL:',
      `/operation/b2b/b2b-client/updateSampleRequest/${id}`,
    );
    console.log('Request ID:', id);
    console.log(
      'Request Payload:',
      JSON.stringify(payload, null, 2),
    );

    const response = await apiClient.post(
      `/operation/b2b/b2b-client/updateSampleRequest/${id}`,
      payload,
    );

    console.log('========== UPDATE SAMPLE REQUEST RESPONSE ==========');
    console.log('Status Code:', response.status);
    console.log('Response Headers:', response.headers);
    console.log(
      'Response Data:',
      JSON.stringify(response.data, null, 2),
    );

    return response.data;
  } catch (error) {
    console.log('========== UPDATE SAMPLE REQUEST ERROR ==========');
    console.log('Error Message:', error.message);
    console.log('Error Code:', error.code);
    console.log('Error Status:', error.response?.status);
    console.log('Error Headers:', error.response?.headers);
    console.log(
      'Error Response:',
      JSON.stringify(error.response?.data, null, 2),
    );
    console.log('Full Error:', error);

    throw error;
  }
},

// markAsRead: async ids => {
//   try {
//     const idList = Array.isArray(ids) ? ids : [ids];
//     const response = await apiClient.put(
//       'global/notifications/getGeneralNotificationV2/markAsRead',
//       { ids: idList },
//     );
//     console.log('markAsRead response:', response.data);
//     return response.data;
//   } catch (error) {
//     console.log('markAsRead error:', error.response?.status, error.response?.data || error);
//     throw error;
//   }
// },

  // 5) Create payment (multipart/form-data)
  // createPayment: formData =>
  //   new Promise(async (resolve, reject) => {
  //     try {
  //       const token = await AsyncStorage.getItem('token'); // <-- your real token key
  //       const base = (apiClient || '').replace(/\/+$/, '');
  //       const url = `${base}/accounts/payment/create`;
  //       console.log('createPayment URL:', url);
  //       console.log('createPayment parts:', JSON.stringify(formData._parts));

  //       const xhr = new XMLHttpRequest();
  //       xhr.open('POST', url);
  //       xhr.setRequestHeader('Accept', 'application/json');
  //       if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
  //       // Do NOT set Content-Type: RN adds the multipart boundary itself.

  //       xhr.timeout = 60000;
  //       xhr.onload = () => {
  //         console.log('createPayment status:', xhr.status, xhr.responseText);
  //         let json = null;
  //         try {
  //           json = JSON.parse(xhr.responseText);
  //         } catch (e) {}
  //         if (xhr.status >= 200 && xhr.status < 300) return resolve(json);
  //         reject({
  //           status: xhr.status,
  //           message: json?.message || `HTTP ${xhr.status}`,
  //           response: { data: json },
  //         });
  //       };
  //       xhr.onerror = () =>
  //         reject({
  //           message: 'Network error: request could not reach the server',
  //         });
  //       xhr.ontimeout = () => reject({ message: 'Requ est timed out' });
  //       xhr.send(formData);
  //     } catch (e) {
  //       reject(e);
  //     }
  //   }),



  createPayment: async formData => {
  try {
    const response = await apiClient.post(
      'accounts/payment/create', // <-- keep your current path here
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        transformRequest: data => data, // stops axios from altering FormData on React Native
      },
    );
    return response.data;
  } catch (error) {
    console.log('createPayment error:', error.response?.data || error);
    throw error;
  }
},
};

export default ClientService;
