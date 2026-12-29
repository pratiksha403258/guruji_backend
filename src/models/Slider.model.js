import mongoose from 'mongoose';

// Each placement has its own image ratio and max number of active slides. Change the numbers here.
// export const PLACEMENTS = Object.freeze({
//   HOME_TOP: 
//   // { ratio: 16 / 9, label: '16:9', max: 5 },
//   // HOME_MIDDLE: { ratio: 3 / 1, label: '3:1', max: 3 },
//   // GURUJI_HOME: { ratio: 2 / 1, label: '2:1', max: 3 },
// });

export const PLACEMENTS = Object.freeze({
  HOME_TOP: { max: 5 },
  HOME_MIDDLE: { max: 3 },
  GURUJI_HOME: { max: 3 },
});

const sliderSchema = new mongoose.Schema(
  {
    placement: { type: String, enum: Object.keys(PLACEMENTS), required: true, index: true },
    title: { type: String, default: '', trim: true, maxlength: 120 },
    image: { type: String, required: true },
    link: { type: String, default: '' },
    sort_order: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Slider = mongoose.model('Slider', sliderSchema);
