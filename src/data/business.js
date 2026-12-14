export const business = {
  name: "Harsh Electronics",
  phone: (import.meta.env.VITE_WHATSAPP_NUMBER || "918949110797").replace(
    /\D/g,
    "",
  ),
  email: import.meta.env.VITE_BUSINESS_EMAIL || "",
  hours: import.meta.env.VITE_BUSINESS_HOURS || "",
  address:
    "Canara Bank ke Samne, BR Birla School Rd, near PF Office, Suraj Nagar, Katariya Choukha, Jodhpur, Rajasthan 342014",
  maps: "https://maps.app.goo.gl/tZRmXumFfacMaEKo7",
  directions:
    "https://www.google.com/maps/dir/?api=1&destination=26.2532785%2C72.9636365",
};
export const phoneLabel =
  "+" + business.phone.replace(/^(91)(\d{5})(\d{5})$/, "$1 $2 $3");
export const whatsapp = (
  message = "Hello Harsh Electronics, I would like some help.",
) => "https://wa.me/" + business.phone + "?text=" + encodeURIComponent(message);
