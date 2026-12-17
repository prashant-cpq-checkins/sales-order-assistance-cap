import cds from '@sap/cds'

const { SAP_URL, SAP_CLIENT, SAP_USERNAME, SAP_PASSWORD } = process.env
const remoteServices = ['API_SALES_ORDER_SRV', 'API_BUSINESS_PARTNER']

if (SAP_URL && SAP_USERNAME && SAP_PASSWORD) {
  for (const name of remoteServices) {
    cds.env.requires[name].credentials = {
      url: SAP_URL.replace(/\/$/, ''),
      path: `/sap/opu/odata/sap/${name}`,
      authentication: 'BasicAuthentication',
      username: SAP_USERNAME,
      password: SAP_PASSWORD,
      headers: { 'sap-client': SAP_CLIENT }
    }
  }
}
