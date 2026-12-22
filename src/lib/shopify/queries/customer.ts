// ─── CUSTOMER AUTH — Shopify Storefront API ───────────────────

export const CUSTOMER_CREATE = `
  mutation CustomerCreate($input: CustomerCreateInput!) {
    customerCreate(input: $input) {
      customer {
        id
        email
        firstName
        lastName
      }
      customerUserErrors {
        code
        field
        message
      }
    }
  }
`

export const CUSTOMER_ACCESS_TOKEN_CREATE = `
  mutation CustomerAccessTokenCreate($input: CustomerAccessTokenCreateInput!) {
    customerAccessTokenCreate(input: $input) {
      customerAccessToken {
        accessToken
        expiresAt
      }
      customerUserErrors {
        code
        field
        message
      }
    }
  }
`

export const CUSTOMER_ACCESS_TOKEN_DELETE = `
  mutation CustomerAccessTokenDelete($customerAccessToken: String!) {
    customerAccessTokenDelete(customerAccessToken: $customerAccessToken) {
      deletedAccessToken
      userErrors {
        field
        message
      }
    }
  }
`

export const GET_CUSTOMER = `
  query GetCustomer($customerAccessToken: String!) {
    customer(customerAccessToken: $customerAccessToken) {
      id
      email
      firstName
      lastName
      phone
      createdAt
      defaultAddress {
        id
        address1
        address2
        city
        zip
        country
        phone
      }
      addresses(first: 10) {
        nodes {
          id
          address1
          address2
          city
          zip
          country
          phone
          name
        }
      }
      orders(first: 20, sortKey: PROCESSED_AT, reverse: true) {
        nodes {
          id
          orderNumber
          processedAt
          canceledAt
          financialStatus
          fulfillmentStatus
          currentTotalPrice { amount currencyCode }
          totalPrice { amount currencyCode }
          totalRefunded { amount currencyCode }
          totalShippingPrice { amount currencyCode }
          shippingDiscountAllocations { allocatedAmount { amount currencyCode } }
          shippingAddress { city }
          customAttributes { key value }
          successfulFulfillments(first: 5) {
            trackingCompany
            trackingInfo(first: 3) { number url }
          }
          lineItems(first: 20) {
            nodes {
              title
              quantity
              currentQuantity
              originalTotalPrice { amount currencyCode }
              discountAllocations { allocatedAmount { amount currencyCode } }
              variant {
                id
                title
                availableForSale
                image { url altText width height }
                price { amount currencyCode }
                product { handle isGiftCard }
              }
            }
          }
        }
      }
    }
  }
`

/** Côté serveur, seulement pour reconnaître le client (lib/loyalty/session). */
export const GET_CUSTOMER_SESSION = `
  query GetCustomerSession($customerAccessToken: String!) {
    customer(customerAccessToken: $customerAccessToken) {
      id
      email
      firstName
      lastName
      phone
      createdAt
    }
  }
`

export const CUSTOMER_UPDATE = `
  mutation CustomerUpdate($customerAccessToken: String!, $customer: CustomerUpdateInput!) {
    customerUpdate(customerAccessToken: $customerAccessToken, customer: $customer) {
      customer {
        id
        email
        firstName
        lastName
        phone
      }
      customerUserErrors {
        code
        field
        message
      }
    }
  }
`

export const CUSTOMER_RECOVER = `
  mutation CustomerRecover($email: String!) {
    customerRecover(email: $email) {
      customerUserErrors {
        code
        field
        message
      }
    }
  }
`

// Nouveau mot de passe depuis le lien d'un e-mail Shopify (lib/lien-compte),
// appelées côté serveur par /api/compte/mot-de-passe.
export const CUSTOMER_RESET_BY_URL = `
  mutation CustomerResetByUrl($url: URL!, $password: String!) {
    customerResetByUrl(resetUrl: $url, password: $password) {
      customerAccessToken {
        accessToken
        expiresAt
      }
      customerUserErrors {
        code
        field
        message
      }
    }
  }
`

export const CUSTOMER_ACTIVATE_BY_URL = `
  mutation CustomerActivateByUrl($url: URL!, $password: String!) {
    customerActivateByUrl(activationUrl: $url, password: $password) {
      customerAccessToken {
        accessToken
        expiresAt
      }
      customerUserErrors {
        code
        field
        message
      }
    }
  }
`

// ─── ADDRESS MUTATIONS ──────────────────────────────────────────

export const CUSTOMER_ADDRESS_CREATE = `
  mutation CustomerAddressCreate($customerAccessToken: String!, $address: MailingAddressInput!) {
    customerAddressCreate(customerAccessToken: $customerAccessToken, address: $address) {
      customerAddress {
        id
        address1
        address2
        city
        zip
        country
        phone
        firstName
        lastName
        company
      }
      customerUserErrors {
        code
        field
        message
      }
    }
  }
`

export const CUSTOMER_ADDRESS_UPDATE = `
  mutation CustomerAddressUpdate($customerAccessToken: String!, $id: ID!, $address: MailingAddressInput!) {
    customerAddressUpdate(customerAccessToken: $customerAccessToken, id: $id, address: $address) {
      customerAddress {
        id
        address1
        address2
        city
        zip
        country
        phone
        firstName
        lastName
        company
      }
      customerUserErrors {
        code
        field
        message
      }
    }
  }
`

export const CUSTOMER_ADDRESS_DELETE = `
  mutation CustomerAddressDelete($customerAccessToken: String!, $id: ID!) {
    customerAddressDelete(customerAccessToken: $customerAccessToken, id: $id) {
      deletedCustomerAddressId
      customerUserErrors {
        code
        field
        message
      }
    }
  }
`

export const CUSTOMER_DEFAULT_ADDRESS_UPDATE = `
  mutation CustomerDefaultAddressUpdate($customerAccessToken: String!, $addressId: ID!) {
    customerDefaultAddressUpdate(customerAccessToken: $customerAccessToken, addressId: $addressId) {
      customer {
        id
        defaultAddress {
          id
        }
      }
      customerUserErrors {
        code
        field
        message
      }
    }
  }
`
