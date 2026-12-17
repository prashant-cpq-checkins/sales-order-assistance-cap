@cds.external: true
service API_BUSINESS_PARTNER {
  @cds.persistence.skip
  entity A_Customer {
    key Customer                    : String(10);
        CustomerName                : String(80);
        CustomerFullName            : String(220);
        CustomerAccountGroup        : String(4);
        OrderIsBlockedForCustomer   : String(2);
        DeliveryIsBlocked           : String(2);
        BillingIsBlockedForCustomer : String(2);
        DeletionIndicator           : Boolean;
  }
}
