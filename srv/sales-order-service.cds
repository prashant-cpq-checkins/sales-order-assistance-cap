using { API_SALES_ORDER_SRV as S4 } from './external/API_SALES_ORDER_SRV';
using { API_BUSINESS_PARTNER as BP } from './external/API_BUSINESS_PARTNER';

@protocol: [
  { kind: 'odata-v4', path: '/odata/sales' },
  { kind: 'agent', path: '/sales' }
]
@agent
@agent.directory: 'agent'
service SalesOrderService {

  @readonly
  entity SalesOrders as projection on S4.A_SalesOrder {
    key SalesOrder                as ID,
        SalesOrderType            as orderType,
        SalesOrganization         as salesOrganization,
        DistributionChannel       as distributionChannel,
        OrganizationDivision      as division,
        SoldToParty               as soldToParty,
        CreationDate              as creationDate,
        RequestedDeliveryDate     as requestedDeliveryDate,
        PurchaseOrderByCustomer   as customerReference,
        TotalNetAmount            as netAmount,
        TransactionCurrency       as currency,
        OverallSDProcessStatus    as overallStatus,
        OverallDeliveryStatus     as deliveryStatus,
        OverallOrdReltdBillgStatus as billingStatus,
        to_Item                   as items : redirected to SalesOrderItems,
        to_Partner                as partners : redirected to SalesOrderPartners
  };

  @readonly
  entity SalesOrderItems as projection on S4.A_SalesOrderItem {
    key SalesOrder             as salesOrder,
    key SalesOrderItem         as itemNo,
        Material               as material,
        SalesOrderItemText     as description,
        RequestedQuantity      as quantity,
        RequestedQuantityUnit  as unit,
        NetAmount              as netAmount,
        TransactionCurrency    as currency,
        ProductionPlant        as plant,
        SDProcessStatus        as status,
        DeliveryStatus         as deliveryStatus
  };

  @readonly
  entity SalesOrderPartners as projection on S4.A_SalesOrderHeaderPartner {
    key SalesOrder      as salesOrder,
    key PartnerFunction as partnerFunction,
        Customer        as customer
  };

  @readonly
  entity Customers as projection on BP.A_Customer {
    key Customer                    as ID,
        CustomerName                as name,
        CustomerFullName            as fullName,
        CustomerAccountGroup        as accountGroup,
        OrderIsBlockedForCustomer   as orderBlocked,
        DeliveryIsBlocked           as deliveryBlocked,
        BillingIsBlockedForCustomer as billingBlocked
  };

  type SalesOrderCreated {
    salesOrder : String(10);
    soldToParty : String(10);
    netAmount : Decimal(16, 3);
    currency : String(5);
    message : String(200);
  }

  @agent.hitl
  action createSalesOrder(
    soldToParty : String(10),
    material : String(40),
    quantity : Decimal(13, 3),
    customerReference : String(35)
  ) returns SalesOrderCreated;
}
