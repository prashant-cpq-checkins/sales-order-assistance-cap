import cds from '@sap/cds'
import registerAgentGraph from './lib/agent-graph.js'
export default class SalesOrderService extends cds.ApplicationService {
  async init() {
    registerAgentGraph(this)

    const salesOrders = await cds.connect.to('API_SALES_ORDER_SRV')
    const partners = await cds.connect.to('API_BUSINESS_PARTNER')
    const defaults = cds.env.salesAgent.create

    this.on('READ', ['SalesOrders', 'SalesOrderItems', 'SalesOrderPartners'], (req) => salesOrders.run(req.query))
    this.on('READ', 'Customers', (req) => partners.run(req.query))

    this.on('createSalesOrder', async (req) => {
      const { soldToParty, material, quantity, customerReference } = req.data

      if (!soldToParty || !material) return req.reject(400, 'A customer and a material are required to create a sales order.')
      if (!(Number(quantity) > 0)) return req.reject(400, 'The quantity must be greater than zero.')
      if (Number(quantity) > defaults.maxQuantity) {
        return req.reject(400, `The quantity cannot exceed ${defaults.maxQuantity} for an order created through this assistant.`)
      }

      const customers = await partners.run(
        SELECT.from('API_BUSINESS_PARTNER.A_Customer').columns('Customer', 'CustomerName', 'OrderIsBlockedForCustomer', 'DeletionIndicator').where({ Customer: soldToParty })
      )
      if (!customers.length) return req.reject(404, `Customer ${soldToParty} does not exist.`)
      if (customers[0].DeletionIndicator || customers[0].OrderIsBlockedForCustomer) {
        return req.reject(409, `Customer ${soldToParty} is blocked for sales orders.`)
      }

      const payload = {
        SalesOrderType: defaults.orderType,
        SalesOrganization: defaults.salesOrganization,
        DistributionChannel: defaults.distributionChannel,
        OrganizationDivision: defaults.division,
        SoldToParty: soldToParty,
        PurchaseOrderByCustomer: customerReference || 'AGENT',
        to_Item: [{ Material: material, RequestedQuantity: String(quantity) }]
      }

      let created
      try {
        created = await salesOrders.send({ method: 'POST', path: '/A_SalesOrder', data: payload })
      } catch (error) {
        return req.reject(502, `SAP rejected the sales order: ${error.message}`)
      }

      const order = created?.d ?? created
      return {
        salesOrder: order.SalesOrder,
        soldToParty: order.SoldToParty,
        netAmount: order.TotalNetAmount,
        currency: order.TransactionCurrency,
        message: `Sales order ${order.SalesOrder} was created for ${customers[0].CustomerName}.`
      }
    })

    return super.init()
  }
}
