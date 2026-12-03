"use strict";

/**
 * Get unique error field name from Mongoose duplicate key error
 */
const uniqueMessage = (error) => {
  let output;
  try {
    const fieldName = error.message.substring(
      error.message.lastIndexOf(".$") + 2,
      error.message.lastIndexOf("_1")
    );
    if (fieldName && fieldName.length < 40) {
      output =
        fieldName.charAt(0).toUpperCase() +
        fieldName.slice(1) +
        " already exists";
    } else {
      output = "Unique field already exists";
    }
  } catch {
    output = "Unique field already exists";
  }
  return output;
};

exports.errorHandler = (error) => {
  let message = "";
  if (error.code) {
    switch (error.code) {
      case 11000:
      case 11001:
        message = uniqueMessage(error);
        break;
      default:
        message = "Something went wrong";
    }
  } else if (error.errors) {
    for (const errorName in error.errors) {
      if (error.errors[errorName].message) {
        message = error.errors[errorName].message;
      }
    }
  } else {
    message = error.message || "Something went wrong";
  }
  return message;
};
